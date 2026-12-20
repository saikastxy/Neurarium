#import "../LibraryStore.h"

// Headless test harness. A test process must always provide an isolated directory.
int main(void) {
    @autoreleasepool {
        if (![NSProcessInfo.processInfo.environment[@"NEUROSCOPE_DATA_DIR"] hasPrefix:@"/"]) return 2;
        NSData *input = NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
        id body = [NSJSONSerialization JSONObjectWithData:input options:0 error:NULL];
        NSString *error = nil;
        NSDictionary *result = LibraryStoreRequest(body, &error);
        if (!result) {
            fprintf(stderr, "%s\n", error.UTF8String);
            return 1;
        }
        NSData *reply = [NSJSONSerialization dataWithJSONObject:result options:0 error:NULL];
        [NSFileHandle.fileHandleWithStandardOutput writeData:reply];
    }
    return 0;
}
