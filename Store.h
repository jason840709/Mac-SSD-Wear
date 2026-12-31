// Single-writer, transactional checkpoint store. No journal or database on the app volume.
#import <sqlite3.h>
#import <sys/file.h>
static sqlite3 *database;
static NSString *recordDir;
static int lockFD=-1;
static BOOL sql(const char *query) {
    return database && sqlite3_exec(database,query,NULL,NULL,NULL)==SQLITE_OK;
}
static void closeStore(void) {
    if(database) sqlite3_close(database);
    database=NULL;
    if(lockFD>=0) close(lockFD);
    lockFD=-1;
}
static NSDictionary *loadStore(NSString *dir) {
    recordDir=dir;
    NSFileManager *fm=NSFileManager.defaultManager;
    if(![fm createDirectoryAtPath:dir withIntermediateDirectories:YES attributes:nil error:NULL]) return nil;
    NSString *path=[dir stringByAppendingPathComponent:@"monitor.sqlite"];
    lockFD=open([[dir stringByAppendingPathComponent:@"session.lock"] fileSystemRepresentation],O_RDWR|O_CREAT|O_NOFOLLOW,0600);
    if(lockFD<0 || flock(lockFD,LOCK_EX|LOCK_NB)!=0) return nil;
    if(sqlite3_open_v2(path.fileSystemRepresentation,&database,SQLITE_OPEN_READWRITE|SQLITE_OPEN_CREATE|SQLITE_OPEN_NOFOLLOW,NULL)!=SQLITE_OK)return nil;
    if(!sql("PRAGMA temp_store=MEMORY; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS samples(h INTEGER PRIMARY KEY, content TEXT NOT NULL);"))return nil;
    sqlite3_stmt *q=NULL;
    if(sqlite3_prepare_v2(database,"SELECT h,content FROM samples",-1,&q,NULL)!=SQLITE_OK) return nil;
    NSMutableDictionary *meta=nil,*rows=[NSMutableDictionary new];
    int status;
    while((status=sqlite3_step(q))==SQLITE_ROW) {
        long long key=sqlite3_column_int64(q,0);
        const void *bytes=sqlite3_column_blob(q,1);
        int n=sqlite3_column_bytes(q,1);
        if(!bytes || n<=0) break;
        id value=[NSJSONSerialization JSONObjectWithData:[NSData dataWithBytesNoCopy:(void*)bytes length:n freeWhenDone:NO] options:NSJSONReadingMutableContainers error:NULL];
        if(![value isKindOfClass:NSDictionary.class]) break;
        if(key==-1)meta=value;
        else if([value[@"t"] isKindOfClass:NSNumber.class]&&[value[@"t"] longLongValue]==key)rows[@(key).stringValue]=value;
        else break;
    }
    sqlite3_finalize(q);
    if(status!=SQLITE_DONE)return nil;
    if(meta){
        if(![meta[@"version"] isKindOfClass:NSNumber.class]||[meta[@"version"] integerValue]!=2)return nil;
        meta[@"rows"]=rows;return meta;
    }
    if(rows.count)return nil;
    NSString *old=[dir stringByAppendingPathComponent:@"history.json"];
    if(![fm fileExistsAtPath:old])return @{};
    NSData *data=[NSData dataWithContentsOfFile:old];
    id obj=data?[NSJSONSerialization JSONObjectWithData:data options:0 error:NULL]:nil;
    return [obj isKindOfClass:NSDictionary.class]?obj:nil;
}
// Store just the changed hours plus preferences. Drop expired hours in the same commit.
static BOOL checkpoint(NSDictionary *change) {
    if(!database||!change||!sql("BEGIN IMMEDIATE"))return NO;
    sqlite3_stmt *q=NULL;
    BOOL ok=sqlite3_prepare_v2(database,"DELETE FROM samples WHERE h>=0 AND h<?",-1,&q,NULL)==SQLITE_OK;
    if(ok)ok=sqlite3_bind_int64(q,1,[change[@"cutoff"] longLongValue])==SQLITE_OK && sqlite3_step(q)==SQLITE_DONE;
    sqlite3_finalize(q);q=NULL;
    if(ok&&[change[@"clear"] boolValue])ok=sql("DELETE FROM samples");
    if(ok)ok=sqlite3_prepare_v2(database,"INSERT OR REPLACE INTO samples(h,content) VALUES(?,?)",-1,&q,NULL)==SQLITE_OK;
    NSMutableDictionary *entries=[change[@"rows"] mutableCopy];
    entries[@"-1"]=change[@"meta"];
    for(NSString *k in entries){
        if(!ok)break;
        if(![NSJSONSerialization isValidJSONObject:entries[k]]){ok=NO;break;}
        NSData *json=[NSJSONSerialization dataWithJSONObject:entries[k] options:0 error:NULL];
        ok=json && sqlite3_reset(q)==SQLITE_OK &&
            sqlite3_bind_int64(q,1,k.longLongValue)==SQLITE_OK&&
            sqlite3_bind_text(q,2,json.bytes,(int)json.length,SQLITE_TRANSIENT)==SQLITE_OK&&sqlite3_step(q)==SQLITE_DONE;
    }
    sqlite3_finalize(q);
    if(ok && sql("COMMIT"))return YES;
    sql("ROLLBACK");return NO;
}
