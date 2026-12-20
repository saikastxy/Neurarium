#import "LibraryStore.h"
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>

// Paired with mcp/store.mjs. Both writers take the kernel lock on a stable
// sibling inode, then re-read the current revision before replacing the data.
static const NSUInteger Limit = 16 * 1024 * 1024;
static const long long MaxRevision = 9007199254740991LL;
static NSString *const Invalid = @"资料库格式无效或版本不受支持。";
static NSString *const TooLarge = @"资料库超过 16 MB 上限。";

static id Fail(NSString **error, NSString *message) {
    *error = message;
    return nil;
}

static NSDictionary *EmptyStore(void) {
    return @{@"version": @1, @"revision": @0, @"libraries": @[], @"scenes": @[], @"request": NSNull.null};
}

static BOOL IsNumber(id value) {
    return [value isKindOfClass:NSNumber.class] && CFGetTypeID((__bridge CFTypeRef)value) != CFBooleanGetTypeID();
}

static BOOL ValidRoot(NSDictionary *data) {
    if (![data isKindOfClass:NSDictionary.class] || data.count != 5) return NO;
    NSNumber *revision = data[@"revision"];
    return IsNumber(data[@"version"]) && [data[@"version"] isEqual:@1] &&
        IsNumber(revision) && revision.doubleValue >= 0 && revision.doubleValue <= MaxRevision &&
        revision.doubleValue == revision.longLongValue &&
        [data[@"libraries"] isKindOfClass:NSArray.class] && [data[@"scenes"] isKindOfClass:NSArray.class] &&
        (data[@"request"] == NSNull.null || [data[@"request"] isKindOfClass:NSDictionary.class]);
}

static BOOL SafeFile(int fd, struct stat *info) {
    return fstat(fd, info) == 0 && S_ISREG(info->st_mode) && info->st_uid == geteuid() && info->st_nlink <= 1;
}

// Foundation accepts trailing commas and UTF-16, while JSON.parse on the MCP
// side does not. Avoid silently repairing a damaged file on the next write.
static BOOL IsStrictUTF8(NSData *data) {
    if (![[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding]) return NO;
    const unsigned char *p = data.bytes;
    BOOL quoted = NO;
    unsigned char previous = 0;
    for (NSUInteger i = 0; i < data.length; i++) {
        unsigned char c = p[i];
        if (!c) return NO;
        if (quoted && c == '\\') { i++; continue; }
        if (c == '"') quoted = !quoted;
        if (quoted || c == ' ' || c == '\t' || c == '\r' || c == '\n') continue;
        if (previous == ',' && (c == '}' || c == ']')) return NO;
        previous = c;
    }
    return YES;
}

static NSDictionary *ReadSnapshot(NSString *path, NSString **error) {
    int file = open(path.fileSystemRepresentation, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK);
    if (file < 0) return errno == ENOENT ? EmptyStore() : Fail(error, @"无法打开资料库文件。");
    struct stat info = {0};
    if (!SafeFile(file, &info) || info.st_size <= 0 || info.st_size > (off_t)Limit) {
        close(file);
        return Fail(error, info.st_size > (off_t)Limit ? TooLarge : Invalid);
    }
    NSMutableData *bytes = [NSMutableData dataWithLength:info.st_size + 1];
    NSUInteger count = 0;
    while (count < bytes.length) {
        ssize_t n = read(file, (char *)bytes.mutableBytes + count, bytes.length - count);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) break;
        count += n;
    }
    close(file);
    if (count != (NSUInteger)info.st_size) return Fail(error, @"读取时资料库发生变化，请重试。");
    bytes.length = count;
    if (!IsStrictUTF8(bytes)) return Fail(error, Invalid);
    NSDictionary *snapshot = [NSJSONSerialization JSONObjectWithData:bytes options:0 error:NULL];
    return ValidRoot(snapshot) ? snapshot : Fail(error, Invalid);
}

static int WriterLock(NSString *dir, NSString **error) {
    NSString *path = [dir stringByAppendingPathComponent:@".library.lock"];
    int flags = O_RDWR | O_CREAT | O_EXLOCK | O_NONBLOCK | O_NOFOLLOW | O_CLOEXEC;
    for (int attempt = 0; attempt <= 250; attempt++) {
        int fd = open(path.fileSystemRepresentation, flags, 0600);
        if (fd >= 0) {
            struct stat info;
            if (SafeFile(fd, &info)) return fd;
            close(fd);
            *error = @"资料库锁文件无效。";
            return -1;
        }
        if (errno != EAGAIN && errno != EINTR) {
            *error = @"无法锁定资料库。";
            return -1;
        }
        usleep(20000);
    }
    *error = @"资料库正在写入，请稍后重试。";
    return -1;
}

static BOOL ReplaceSnapshot(NSString *path, NSData *bytes) {
    NSString *temp = [path stringByAppendingFormat:@".%@.tmp", NSUUID.UUID.UUIDString];
    int file = open(temp.fileSystemRepresentation, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
    if (file < 0) return NO;
    NSUInteger count = 0;
    while (count < bytes.length) {
        ssize_t n = write(file, (const char *)bytes.bytes + count, bytes.length - count);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) break;
        count += n;
    }
    BOOL ok = count == bytes.length && fsync(file) == 0;
    if (close(file) != 0) ok = NO;
    if (ok && rename(temp.fileSystemRepresentation, path.fileSystemRepresentation) == 0) return YES;
    unlink(temp.fileSystemRepresentation);
    return NO;
}

NSDictionary *LibraryStoreRequest(id body, NSString **error) {
    *error = nil;
    if (![body isKindOfClass:NSDictionary.class]) return Fail(error, Invalid);
    BOOL commit = [body[@"action"] isEqual:@"commit"];
    if (!commit && ![body[@"action"] isEqual:@"read"]) return Fail(error, @"未知资料库操作。");

    NSString *dir = NSProcessInfo.processInfo.environment[@"NEUROSCOPE_DATA_DIR"] ?:
        [NSHomeDirectory() stringByAppendingPathComponent:@"Library/Application Support/NeuroScope"];
    if (![dir hasPrefix:@"/"]) return Fail(error, @"资料库目录必须是绝对路径。");
    dir = dir.stringByStandardizingPath;
    NSString *path = [dir stringByAppendingPathComponent:@"library.json"];
    NSData *bytes = nil;
    NSMutableDictionary *next = nil;
    long long expected = 0;
    if (commit) {
        NSDictionary *data = body[@"data"];
        if (!ValidRoot(data) || ![NSJSONSerialization isValidJSONObject:data]) return Fail(error, Invalid);
        expected = [data[@"revision"] longLongValue];
        if (expected == MaxRevision) return Fail(error, Invalid);
        next = [data mutableCopy];
        next[@"revision"] = @(expected + 1);
        bytes = [NSJSONSerialization dataWithJSONObject:next options:NSJSONWritingWithoutEscapingSlashes error:NULL];
        if (!bytes) return Fail(error, Invalid);
        if (bytes.length > Limit) return Fail(error, TooLarge);
        if (![NSFileManager.defaultManager createDirectoryAtPath:dir withIntermediateDirectories:YES
            attributes:@{NSFilePosixPermissions: @0700} error:NULL]) return Fail(error, @"无法创建资料库目录。");
    }
    struct stat info;
    if (lstat(dir.fileSystemRepresentation, &info) < 0) {
        if (errno == ENOENT && !commit) return EmptyStore();
        return Fail(error, @"无法打开资料库目录。");
    }
    if (!S_ISDIR(info.st_mode) || info.st_uid != geteuid() || (info.st_mode & 0022))
        return Fail(error, @"资料库目录必须由当前用户独占写入，且不能是符号链接。");
    if (!commit) return ReadSnapshot(path, error);

    int lock = WriterLock(dir, error);
    if (lock < 0) return nil;
    NSDictionary *current = ReadSnapshot(path, error);
    if (current) {
        if ([current[@"revision"] longLongValue] != expected)
            *error = @"CONFLICT 资料库已更新，请刷新后重试。";
        else if (!ReplaceSnapshot(path, bytes))
            *error = @"无法写入资料库，请检查权限及可用空间。";
    }
    close(lock);
    return *error ? nil : next;
}
