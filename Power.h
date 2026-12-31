// Read local macOS PowerLog snapshots without changing them or reading messages, documents or web history.
// Optional, undocumented tables: never infer zeros when this macOS version omits a column.
#import <sqlite3.h>
#import <zlib.h>

static NSString *cleanID(const unsigned char *bundle,const unsigned char *name){
    NSString *s=bundle&&*bundle?[NSString stringWithUTF8String:(const char *)bundle]:nil;
    if(!s.length&&name)s=[NSString stringWithUTF8String:(const char *)name];
    if(!s.length)return @"unknown";
    if([s hasPrefix:@"application."])s=[s substringFromIndex:12];
    NSRange r=[s rangeOfString:@"(\\.[0-9]{4,})+$|\\.[A-Fa-f0-9-]{32,}.*$" options:NSRegularExpressionSearch];
    if(r.location!=NSNotFound)s=[s substringToIndex:r.location];
    if([s containsString:@"/"]||s.length>160)return @"unknown";
    return s;
}
static NSMutableData *unpack(NSString *path){
    gzFile f=gzopen(path.fileSystemRepresentation,"rb");if(!f)return nil;
    NSMutableData *data=[NSMutableData data];char buf[65536];int n;
    while((n=gzread(f,buf,sizeof(buf)))>0){
        [data appendBytes:buf length:n];
        if(data.length>128*1024*1024){gzclose(f);return nil;}
    }
    if(gzclose(f)!=Z_OK||n<0||data.length<100||memcmp(data.bytes,"SQLite format 3\0",16))return nil;
    // SQLite's documented deserialize interface needs rollback mode for a standalone memory image.
    uint8_t *bytes=data.mutableBytes;bytes[18]=bytes[19]=1;
    return data;
}
// Match the local clock hours used in engine.js, including fractional UTC offsets.
static long long localBucket(long long t){
    NSTimeInterval stamp=t/1000.;
    NSInteger offset=[NSTimeZone.localTimeZone secondsFromGMTForDate:[NSDate dateWithTimeIntervalSince1970:stamp]];
    long long shift=(offset%3600)*1000LL;
    return (t+shift)/3600000*3600000-shift;
}
static NSDictionary *powerLog(void){
    const long long fineSince=now()-25*3600000LL;
    NSString *dir=@"/private/var/db/powerlog/Library/BatteryLife",*archive=[dir stringByAppendingPathComponent:@"Archives"];
    NSMutableArray *paths=[NSMutableArray new];
    for(NSString *name in [[NSFileManager.defaultManager contentsOfDirectoryAtPath:archive error:NULL] sortedArrayUsingSelector:@selector(compare:)]){
        if([name hasPrefix:@"powerlog_"]&&[name hasSuffix:@".PLSQL.gz"])[paths addObject:[archive stringByAppendingPathComponent:name]];
    }
    [paths addObject:[dir stringByAppendingPathComponent:@"CurrentPowerlog.PLSQL"]];
    NSMutableDictionary *buckets=[NSMutableDictionary new],*swap=[NSMutableDictionary new],*memory=[NSMutableDictionary new];
    NSMutableSet *seen=[NSMutableSet new]; int errors=0,duplicates=0;
    long long earliest=LLONG_MAX,latest=0;
    for(NSString *file in paths)@autoreleasepool{
        sqlite3 *db=NULL; sqlite3_stmt *q=NULL;
        struct stat st;
        if(lstat(file.fileSystemRepresentation,&st)||!S_ISREG(st.st_mode)){errors++;continue;}
        BOOL zipped=[file hasSuffix:@".gz"];
        __attribute__((objc_precise_lifetime)) NSMutableData *raw=nil;
        if(zipped){
            raw=unpack(file);
            if(!raw||sqlite3_open(":memory:",&db)!=SQLITE_OK||
                sqlite3_deserialize(db,"main",raw.mutableBytes,raw.length,raw.length,SQLITE_DESERIALIZE_READONLY)!=SQLITE_OK){
                errors++;sqlite3_close(db);continue;
            }
        }else{
            // A normal read-only transaction includes committed WAL frames when available.
            if(sqlite3_open_v2(file.fileSystemRepresentation,&db,SQLITE_OPEN_READONLY|SQLITE_OPEN_NOFOLLOW,NULL)!=SQLITE_OK){
                errors++;sqlite3_close(db);continue;
            }
        }
        sqlite3_busy_timeout(db,300);
        sqlite3_exec(db,"PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; PRAGMA temp_store=MEMORY; BEGIN;",NULL,NULL,NULL);
        const char *source="SELECT timestamp,timestampEnd,LaunchdCoalitionId,BundleId,LaunchdName,byteswritten FROM PLCoalitionAgent_EventInterval_CoalitionInterval";
        int rc=sqlite3_prepare_v2(db,source,-1,&q,NULL);
        if(rc==SQLITE_OK)while((rc=sqlite3_step(q))==SQLITE_ROW)@autoreleasepool{
            long long a=llround(sqlite3_column_double(q,0)*1000),b=llround(sqlite3_column_double(q,1)*1000);
            long long bytes=sqlite3_column_int64(q,5);
            if(a<1000000000000LL||b<=a||b>now()+60000||bytes<0||sqlite3_column_type(q,5)==SQLITE_NULL)continue;
            earliest=MIN(earliest,a);latest=MAX(latest,b);
            if(!bytes)continue;
            NSString *key=cleanID(sqlite3_column_text(q,3),sqlite3_column_text(q,4));
            NSString *uid=[NSString stringWithFormat:@"%lld-%lld-%lld-%@-%lld",a,b,sqlite3_column_int64(q,2),key,bytes];
            if([seen containsObject:uid]){duplicates++;continue;}[seen addObject:uid];
            // Assign an entire interval to its ending hour. Retain the real interval boundaries for peaks.
            long long h=localBucket(b-1);
            NSString *k=@(h).stringValue;
            if(!buckets[k])buckets[k]=[@{@"t":@(h),@"start":@(a),@"end":@(b),@"apps":[NSMutableDictionary new]}mutableCopy];
            NSMutableDictionary *row=buckets[k],*apps=row[@"apps"];
            row[@"start"]=@(MIN(a,[row[@"start"] longLongValue]));
            row[@"end"]=@(MAX(b,[row[@"end"] longLongValue]));
            if(b>fineSince){
                if(!row[@"tail"])row[@"tail"]=[NSMutableArray new];
                [row[@"tail"]addObject:@[key,@(bytes),@(a),@(b)]];
            }
            NSArray *old=apps[key];
            long long sum=[old[0] longLongValue]+bytes;
            apps[key]=bytes>[old[1] longLongValue]?@[@(sum),@(bytes),@(a),@(b)]:@[@(sum),old[1],old[2],old[3]];
        }
        if(rc!=SQLITE_DONE)errors++;
        sqlite3_finalize(q);q=NULL;
        if(sqlite3_prepare_v2(db,"SELECT timestamp,SwapOuts,SwapUsedSize FROM PLPerformanceAgent_EventPoint_SystemMemory WHERE SwapOuts IS NOT NULL",-1,&q,NULL)==SQLITE_OK){
            while(sqlite3_step(q)==SQLITE_ROW){
                long long t=llround(sqlite3_column_double(q,0)*1000);
                swap[@(t)]=@[@(sqlite3_column_int64(q,1)),@(sqlite3_column_int64(q,2))];
            }
        }
        sqlite3_finalize(q);q=NULL;
        if(sqlite3_prepare_v2(db,"SELECT timestamp,LaunchdName,memory_compressed_size FROM PLCoalitionAgent_EventPoint_CoalitionMemory WHERE memory_compressed_size>0",-1,&q,NULL)==SQLITE_OK){
            while(sqlite3_step(q)==SQLITE_ROW)@autoreleasepool{
                long long t=llround(sqlite3_column_double(q,0));
                if(!memory[@(t)])memory[@(t)]=[NSMutableDictionary new];
                NSString *key=cleanID(NULL,sqlite3_column_text(q,1));
                memory[@(t)][key]=@(sqlite3_column_int64(q,2)+[memory[@(t)][key] longLongValue]);
            }
        }
        sqlite3_finalize(q);sqlite3_close(db);
    }
    NSNumber *prior=nil;
    for(NSNumber *stamp in [swap.allKeys sortedArrayUsingSelector:@selector(compare:)]){
        long long t=stamp.longLongValue,h=localBucket(t-1);
        NSMutableDictionary *r=buckets[@(h).stringValue];
        long long pageDiff=[swap[stamp][0] longLongValue]-[swap[prior?:stamp][0] longLongValue];
        if(r && prior && t-prior.longLongValue<=3900000 && pageDiff>=0){
            if(t>fineSince){
                if(!r[@"swapTail"])r[@"swapTail"]=[NSMutableArray new];
                [r[@"swapTail"]addObject:@[prior,stamp,@(pageDiff)]];
            }
            r[@"pages"]=@(pageDiff+[r[@"pages"] longLongValue]);
            if(!r[@"peakOut"]||pageDiff>[r[@"peakOut"] longLongValue]){
                r[@"peakOut"]=@(pageDiff);r[@"from"]=prior;r[@"to"]=stamp;
                NSDictionary *m=nil;
                long long sec=llround(t/1000.);
                for(int i=0;i<=2&&!m;i++)m=memory[@(sec-i)]?:memory[@(sec+i)];
                NSMutableArray *top=[NSMutableArray new];
                for(NSString *n in [m keysSortedByValueUsingSelector:@selector(compare:)].reverseObjectEnumerator){
                    [top addObject:@[n,m[n]]];if(top.count==4)break;
                }
                r[@"memory"]=top;
            }
        }
        prior=stamp;
    }
    return @{@"rows":buckets,@"oldest":@(latest?earliest:0),@"last":@(latest),@"errors":@(errors),@"duplicates":@(duplicates)};
}
