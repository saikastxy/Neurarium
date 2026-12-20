// Reuse the shipping delegate. Only app startup and test result reporting differ.
#define main NeuroScopeMain
#import "../native/main.m"
#undef main

@interface BridgeProbe : AppDelegate
@end

@implementation BridgeProbe
- (void)applicationDidFinishLaunching:(NSNotification *)notification {
    WKWebViewConfiguration *config = self.browserConfiguration;
    config.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
    [config.userContentController addScriptMessageHandler:self name:@"result"];
    self.browser = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, 1024, 680) configuration:config];
    [self loadBundledPage];
}

- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message {
    if (![message.name isEqualToString:@"result"] || !message.frameInfo.isMainFrame) exit(3);
    NSData *output = [NSJSONSerialization dataWithJSONObject:message.body options:0 error:NULL];
    [NSFileHandle.fileHandleWithStandardOutput writeData:output];
    exit(0);
}
@end

int main(void) {
    @autoreleasepool {
        NSString *dir = NSProcessInfo.processInfo.environment[@"NEUROSCOPE_DATA_DIR"];
        if (![dir hasPrefix:@"/"] || ![NSBundle.mainBundle.bundleIdentifier isEqual:@"local.neuroscope.bridgeprobe"]) return 2;
        NSApplication *app = NSApplication.sharedApplication;
        [app setActivationPolicy:NSApplicationActivationPolicyProhibited];
        BridgeProbe *probe = [BridgeProbe new];
        app.delegate = probe;
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 15 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
            fprintf(stderr, "Timed out waiting for the local WKWebView fixture.\n");
            exit(4);
        });
        [app run];
    }
    return 0;
}
