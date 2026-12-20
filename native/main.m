#import <AppKit/AppKit.h>
#import <ImageIO/ImageIO.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#import <WebKit/WebKit.h>
#import "LibraryStore.h"

// Only the non-interactive part of the 64 pt header participates in window drags.
@interface HeaderDragArea : NSView
@end

@implementation HeaderDragArea
- (BOOL)acceptsFirstMouse:(NSEvent *)event { return YES; }
- (void)mouseDown:(NSEvent *)event {
    if (event.clickCount == 2) [self.window performZoom:nil];
    else [self.window performWindowDragWithEvent:event];
}
@end

static UTType *ImageType(NSString *filename) {
    return @{@"png": UTTypePNG, @"jpg": UTTypeJPEG, @"jpeg": UTTypeJPEG,
             @"webp": UTTypeWebP, @"tiff": UTTypeTIFF, @"tif": UTTypeTIFF}
             [filename.pathExtension.lowercaseString];
}

// WebKit can silently return PNG for unsupported canvas encoders. Check the bytes,
// and use ImageIO for the explicit PNG-to-TIFF bridge used by the export dialog.
static NSData *ExportData(NSString *dataURL, UTType *type) {
    NSRange separator = [dataURL rangeOfString:@";base64,"];
    if (![dataURL hasPrefix:@"data:image/"] || separator.location == NSNotFound || !type) return nil;
    NSString *encoded = [dataURL substringFromIndex:NSMaxRange(separator)];
    NSData *data = [[NSData alloc] initWithBase64EncodedString:encoded options:0];
    if (!data.length) return nil;
    CGImageSourceRef source = CGImageSourceCreateWithData((__bridge CFDataRef)data, NULL);
    if (!source) return nil;
    NSString *actual = (__bridge NSString *)CGImageSourceGetType(source);
    NSData *output = nil;
    if (CGImageSourceGetStatus(source) == kCGImageStatusComplete && CGImageSourceGetCount(source) == 1) {
        if ([actual isEqualToString:type.identifier]) {
            output = data;
        } else if ([type isEqual:UTTypeTIFF] && [actual isEqualToString:UTTypePNG.identifier]) {
            NSMutableData *tiff = [NSMutableData data];
            CGImageDestinationRef destination = CGImageDestinationCreateWithData(
                (__bridge CFMutableDataRef)tiff, (__bridge CFStringRef)type.identifier, 1, NULL);
            if (destination) {
                CGImageDestinationAddImageFromSource(destination, source, 0, NULL);
                if (CGImageDestinationFinalize(destination)) output = tiff;
                CFRelease(destination);
            }
        }
    }
    CFRelease(source);
    return output;
}

static NSMenu *Submenu(NSMenu *bar, NSString *title) {
    NSMenu *menu = [[NSMenu alloc] initWithTitle:title];
    [bar addItemWithTitle:title action:NULL keyEquivalent:@""].submenu = menu;
    return menu;
}

@interface AppDelegate : NSObject <NSApplicationDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply, WKNavigationDelegate>
@property (strong) NSWindow *window;
@property (strong) WKWebView *browser;
@property (strong) NSURL *page;
@property (strong) dispatch_queue_t libraryQueue;
@property BOOL saving;
@end

@implementation AppDelegate
- (void)buildMenu {
    NSMenu *bar = [[NSMenu alloc] init];
    NSMenu *app = Submenu(bar, @"Neurarium");
    [app addItemWithTitle:@"关于 Neurarium" action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];
    [app addItem:NSMenuItem.separatorItem];
    [app addItemWithTitle:@"隐藏 Neurarium" action:@selector(hide:) keyEquivalent:@"h"];
    [app addItemWithTitle:@"隐藏其他" action:@selector(hideOtherApplications:) keyEquivalent:@"h"].keyEquivalentModifierMask = NSEventModifierFlagCommand | NSEventModifierFlagOption;
    [app addItemWithTitle:@"显示全部" action:@selector(unhideAllApplications:) keyEquivalent:@""];
    [app addItem:NSMenuItem.separatorItem];
    [app addItemWithTitle:@"退出 Neurarium" action:@selector(terminate:) keyEquivalent:@"q"];

    NSMenu *file = Submenu(bar, @"文件");
    [file addItemWithTitle:@"导出图片…" action:@selector(openExport:) keyEquivalent:@"s"].target = self;
    [file addItemWithTitle:@"关闭窗口" action:@selector(performClose:) keyEquivalent:@"w"];

    NSMenu *edit = Submenu(bar, @"编辑");
    [edit addItemWithTitle:@"撤销" action:@selector(undo:) keyEquivalent:@"z"];
    [edit addItemWithTitle:@"重做" action:@selector(redo:) keyEquivalent:@"Z"];
    [edit addItem:NSMenuItem.separatorItem];
    [edit addItemWithTitle:@"剪切" action:@selector(cut:) keyEquivalent:@"x"];
    [edit addItemWithTitle:@"拷贝" action:@selector(copy:) keyEquivalent:@"c"];
    [edit addItemWithTitle:@"粘贴" action:@selector(paste:) keyEquivalent:@"v"];
    [edit addItemWithTitle:@"全选" action:@selector(selectAll:) keyEquivalent:@"a"];

    NSMenu *view = Submenu(bar, @"显示");
    [view addItemWithTitle:@"进入全屏幕" action:@selector(toggleFullScreen:) keyEquivalent:@"f"].keyEquivalentModifierMask = NSEventModifierFlagCommand | NSEventModifierFlagControl;
    NSMenu *window = Submenu(bar, @"窗口");
    [window addItemWithTitle:@"最小化" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    [window addItemWithTitle:@"缩放" action:@selector(performZoom:) keyEquivalent:@""];
    NSApp.mainMenu = bar;
    NSApp.windowsMenu = window;
}

- (WKWebViewConfiguration *)browserConfiguration {
    WKWebViewConfiguration *configuration = [[WKWebViewConfiguration alloc] init];
    [configuration.userContentController addScriptMessageHandler:self name:@"saveImage"];
    self.libraryQueue = dispatch_queue_create("local.neuroscope.library", DISPATCH_QUEUE_SERIAL);
    [configuration.userContentController addScriptMessageHandlerWithReply:self
        contentWorld:WKContentWorld.pageWorld name:@"library"];
    return configuration;
}

- (void)loadBundledPage {
    self.browser.navigationDelegate = self;
    NSURL *root = [NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"web" isDirectory:YES];
    self.page = [root URLByAppendingPathComponent:@"index.html"];
    [self.browser loadFileURL:self.page allowingReadAccessToURL:root];
}

- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    NSApp.appearance = [NSAppearance appearanceNamed:NSAppearanceNameDarkAqua];
    [self buildMenu];
    NSRect visible = NSScreen.mainScreen.visibleFrame;
    NSRect frame = NSMakeRect(0, 0, MIN(1480, visible.size.width), MIN(920, visible.size.height));
    NSWindowStyleMask style = NSWindowStyleMaskTitled | NSWindowStyleMaskClosable |
        NSWindowStyleMaskMiniaturizable | NSWindowStyleMaskResizable | NSWindowStyleMaskFullSizeContentView;
    NSWindow *window = [[NSWindow alloc] initWithContentRect:frame styleMask:style backing:NSBackingStoreBuffered defer:NO];
    self.window = window;
    window.title = @"Neurarium";
    window.releasedWhenClosed = NO;
    window.titlebarAppearsTransparent = YES;
    window.titleVisibility = NSWindowTitleHidden;
    window.titlebarSeparatorStyle = NSTitlebarSeparatorStyleNone;
    window.toolbarStyle = NSWindowToolbarStyleUnified;
    window.toolbar = [[NSToolbar alloc] initWithIdentifier:@"NeuroScopeHeader"];
    window.tabbingMode = NSWindowTabbingModeDisallowed;
    window.collectionBehavior = NSWindowCollectionBehaviorFullScreenPrimary;
    window.contentMinSize = NSMakeSize(MIN(1024, visible.size.width), MIN(680, visible.size.height));
    window.backgroundColor = [NSColor colorWithWhite:0.075 alpha:1];

    NSRect bounds = window.contentView.bounds;
    self.browser = [[WKWebView alloc] initWithFrame:bounds configuration:self.browserConfiguration];
    self.browser.underPageBackgroundColor = window.backgroundColor;
    self.browser.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    [window.contentView addSubview:self.browser];
    HeaderDragArea *drag = [[HeaderDragArea alloc] initWithFrame:NSMakeRect(
        0, NSHeight(bounds) - 64, NSWidth(bounds) - 470, 64)];
    drag.autoresizingMask = NSViewWidthSizable | NSViewMinYMargin;
    [window.contentView addSubview:drag];
    [window center];
    [window setFrameAutosaveName:@"NeuroScopeMain"];
    [window makeKeyAndOrderFront:nil];
    [window makeFirstResponder:self.browser];
    if (@available(macOS 14.0, *)) [NSApp activate];
    else [NSApp activateIgnoringOtherApps:YES];

    [self loadBundledPage];
}

- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)app { return YES; }

- (void)openExport:(id)sender {
    if (!self.saving) [self.browser evaluateJavaScript:@"window.openExport?.()" completionHandler:nil];
}

- (BOOL)isLocalPage:(NSURL *)url {
    return url.isFileURL && [url.standardizedURL.path isEqualToString:self.page.standardizedURL.path];
}

- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action
    decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler {
    NSURL *url = action.request.URL;
    if (action.targetFrame.isMainFrame && [self isLocalPage:url]) {
        decisionHandler(WKNavigationActionPolicyAllow);
        return;
    }
    // Keep the native bridge confined to the bundled page, including target="_blank" links.
    decisionHandler(WKNavigationActionPolicyCancel);
    if (action.sourceFrame.isMainFrame && [self isLocalPage:webView.URL] &&
        (action.navigationType == WKNavigationTypeLinkActivated || !action.targetFrame) &&
        [@[@"https", @"http"] containsObject:url.scheme.lowercaseString]) {
        [NSWorkspace.sharedWorkspace openURL:url];
    }
}

- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView {
    [webView loadFileURL:self.page allowingReadAccessToURL:self.page.URLByDeletingLastPathComponent];
}

- (void)userContentController:(WKUserContentController *)controller
      didReceiveScriptMessage:(WKScriptMessage *)message
                 replyHandler:(void (^)(id, NSString *))reply {
    if (![message.name isEqualToString:@"library"] || message.webView != self.browser ||
        !message.frameInfo.isMainFrame || ![self isLocalPage:self.browser.URL] ||
        ![self isLocalPage:message.frameInfo.request.URL]) {
        reply(nil, @"仅应用内的本地首页可以访问资料库。");
        return;
    }
    id body = message.body;
    dispatch_async(self.libraryQueue, ^{
        @autoreleasepool {
            NSString *error = nil;
            NSDictionary *snapshot = LibraryStoreRequest(body, &error);
            dispatch_async(dispatch_get_main_queue(), ^{ reply(snapshot, error); });
        }
    });
}

- (void)finishSave:(NSString *)status {
    self.saving = NO;
    NSString *callback = [NSString stringWithFormat:@"window.onNativeSave?.('%@')", status];
    [self.browser evaluateJavaScript:callback completionHandler:nil];
}

- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message {
    if (message.webView != self.browser || !message.frameInfo.isMainFrame ||
        ![self isLocalPage:self.browser.URL] || self.saving) return;
    NSDictionary *body = [message.body isKindOfClass:NSDictionary.class] ? message.body : nil;
    NSString *name = body[@"filename"];
    NSString *url = body[@"dataURL"];
    if (![name isKindOfClass:NSString.class] || ![url isKindOfClass:NSString.class] || !ImageType(name)) {
        [self finishSave:@"error"];
        return;
    }
    self.saving = YES;
    UTType *type = ImageType(name);
    NSSavePanel *panel = NSSavePanel.savePanel;
    panel.allowedContentTypes = @[type];
    panel.allowsOtherFileTypes = NO;
    panel.canCreateDirectories = YES;
    panel.nameFieldStringValue = name.lastPathComponent;
    panel.extensionHidden = NO;
    [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse response) {
        if (response != NSModalResponseOK) {
            [self finishSave:@"cancelled"];
            return;
        }
        NSURL *destination = panel.URL;
        dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
            NSData *data = ExportData(url, type);
            BOOL saved = [data writeToURL:destination options:NSDataWritingAtomic error:NULL];
            dispatch_async(dispatch_get_main_queue(), ^{
                [self finishSave:saved ? @"saved" : @"error"];
            });
        });
    }];
}
@end

int main(void) {
    @autoreleasepool {
        NSApplication *app = NSApplication.sharedApplication;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        AppDelegate *delegate = [AppDelegate new];
        app.delegate = delegate;
        [app run];
    }
    return 0;
}
