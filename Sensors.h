#import "Language.h"
#import <DiskArbitration/DiskArbitration.h>
#import <IOKit/storage/nvme/NVMeSMARTLibExternal.h>
#import <libproc.h>
#import <mach/mach.h>
#import <mach/mach_time.h>
#import <sys/stat.h>
#import <sys/sysctl.h>
#import <sys/mount.h>
#import "smart.h"
#import <CommonCrypto/CommonDigest.h>

static long long now(void){ return llround(NSDate.date.timeIntervalSince1970*1000); }
static id prop(io_object_t obj,NSString *key) {
    return (__bridge_transfer id)IORegistryEntryCreateCFProperty(obj,(__bridge CFStringRef)key,NULL,0);
}
static NSDictionary *readSmart(io_object_t dev) {
    IOCFPlugInInterface **plugin=NULL;
    int32_t score=0;
    if(IOCreatePlugInInterfaceForService(dev,kIONVMeSMARTUserClientTypeID,kIOCFPlugInInterfaceID,&plugin,&score) || !plugin) return nil;
    IONVMeSMARTInterface **iface=NULL;
    NSMutableDictionary *out=nil;
    if(!(*plugin)->QueryInterface(plugin,CFUUIDGetUUIDBytes(kIONVMeSMARTInterfaceID),(void**)&iface) && iface) {
        NVMeSMARTData page={0};
        Health h;
        if(!(*iface)->SMARTReadData(iface,&page) && decodeHealth((const uint8_t*)&page,&h)) {
            out=[@{@"warning":@(h.warning),@"used":@(h.used),@"time":@(now())} mutableCopy];
            if(h.written>0)out[@"written"]=@(h.written);
            if(h.temperature>=-40 && h.temperature<=150)out[@"temp"]=@(h.temperature);
            if(page.AVAILABLE_SPARE<=100)out[@"spare"]=@(page.AVAILABLE_SPARE);
            if(!page.POWER_ON_HOURS[1])out[@"hours"]=@(page.POWER_ON_HOURS[0]);
            if(!page.MEDIA_ERRORS[1])out[@"errors"]=@(page.MEDIA_ERRORS[0]);
        }
        (*iface)->Release(iface);
    }
    IODestroyPlugInInterface(plugin);
    return out;
}
// Enumerate whole physical block drivers, never APFS volumes or snapshots.
// A local fingerprint is used only to avoid joining different devices after a swap.
// Never send the serial number to JavaScript or use it in the UI.
static NSString *diskFingerprint(id serial,NSString *name,NSNumber *capacity) {
    if(![serial isKindOfClass:NSString.class]||!name||!capacity)return nil;
    NSString *clean=[serial stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    if(clean.length<4||[clean.lowercaseString isEqual:@"unknown"]||![clean stringByTrimmingCharactersInSet:[NSCharacterSet characterSetWithCharactersInString:@"0- "]].length)return nil;
    NSString *value=[NSString stringWithFormat:@"Disk:v1/%@/%@/%@",name,capacity,clean];
    NSData *data=[value dataUsingEncoding:NSUTF8StringEncoding];
    unsigned char digest[CC_SHA256_DIGEST_LENGTH];CC_SHA256(data.bytes,(CC_LONG)data.length,digest);
    return [[NSData dataWithBytes:digest length:16] base64EncodedStringWithOptions:0];
}
// Read only non-unique hardware labels. Do not bridge the full controller
// dictionary to the dashboard. Identification fields can differ by supplier.
static NSString *hardwareLabel(id value){
    if(![value isKindOfClass:NSString.class])return nil;
    NSString *s=[value stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    if(!s.length||s.length>80||[s rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location!=NSNotFound)return nil;
    return s;
}
static NSString *systemLabel(const char *key){
    char buf[128]={0};size_t len=sizeof(buf)-1;
    if(sysctlbyname(key,buf,&len,NULL,0))return nil;
    return hardwareLabel([NSString stringWithUTF8String:buf]);
}
static NSDictionary *flashLabels(NSDictionary *controller){
    if(![controller isKindOfClass:NSDictionary.class])return @{};
    NSMutableDictionary *info=[NSMutableDictionary new];
    NSString *vendor=hardwareLabel(controller[@"vendor-name"]),*type=hardwareLabel(controller[@"nand-marketing-name"]);
    if(vendor)info[@"vendor"]=vendor;
    if(type)info[@"type"]=type;
    NSNumber *bits=controller[@"default-bits-per-cell"];
    if([bits isKindOfClass:NSNumber.class]&&bits.intValue>=1&&bits.intValue<=4)info[@"bits"]=bits;
    return info;
}
static NSArray *disks(BOOL health){
    static NSMutableDictionary *cache,*chips;
    if(!chips)chips=[NSMutableDictionary new];
    if(!cache)cache=[NSMutableDictionary new];
    NSMutableArray *result=[NSMutableArray new];
    io_iterator_t it=0;
    if(IOServiceGetMatchingServices(0,IOServiceMatching("IOBlockStorageDriver"),&it))return result;
    io_object_t driver;
    while((driver=IOIteratorNext(it))){
        io_object_t child=0,smart=0,node=driver,parent=0;
        IORegistryEntryGetChildEntry(driver,"IOService",&child);
        NSString *bsd=child?prop(child,@"BSD Name"):nil,*model=nil,*location=nil,*medium=nil,*serial=nil;
        uint64_t uid=0;
        IORegistryEntryGetRegistryEntryID(driver,&uid);
        NSString *key=@(uid).stringValue;
        NSDictionary *chip=chips[key];
        for(int i=0;i<10;i++){
            if(!chip){
                NSDictionary *labels=flashLabels(prop(node,@"Controller Characteristics"));
                if(labels.count)chip=labels;
            }
            NSDictionary *pc=prop(node,@"Protocol Characteristics"),*dc=prop(node,@"Device Characteristics");
            location=location?:pc[@"Physical Interconnect Location"];
            model=model?:dc[@"Product Name"];
            medium=medium?:dc[@"Medium Type"];
            if(dc&&[location isEqual:@"Internal"])serial=serial?:dc[@"Serial Number"];
            if(!smart&&[prop(node,@"NVMe SMART Capable") boolValue]){smart=node;IOObjectRetain(smart);}
            if(IORegistryEntryGetParentEntry(node,"IOService",&parent))break;
            if(node!=driver)IOObjectRelease(node);
            node=parent;
        }
        if(node!=driver)IOObjectRelease(node);
        if(!location&&child){
            DASessionRef session=DASessionCreate(NULL);
            DADiskRef disk=session?DADiskCreateFromIOMedia(NULL,session,child):NULL;
            if(disk){
                NSDictionary *desc=CFBridgingRelease(DADiskCopyDescription(disk));
                NSNumber *inside=desc[(__bridge NSString*)kDADiskDescriptionDeviceInternalKey];
                if(inside)location=inside.boolValue?@"Internal":@"External";
                CFRelease(disk);
            }
            if(session)CFRelease(session);
        }
        BOOL inside=[location isEqual:@"Internal"]&&![medium isEqual:@"Rotational"];
        NSMutableDictionary *d=[@{@"id":key,@"internal":@(inside),@"name":inside?(model?:bsd?:UI(@"內建磁碟",@"Internal drive")):UI(@"其他磁碟",@"Other drive")} mutableCopy];
        if(inside&&bsd)d[@"bsd"]=bsd;
        if(inside&&child&&prop(child,@"Size"))d[@"capacity"]=prop(child,@"Size");
        NSNumber *bytes=prop(driver,@"Statistics")[@"Bytes (Write)"];
        if(bytes)d[@"bytes"]=bytes;
        if(inside){
            if(chip.count){chips[key]=chip;d[@"flash"]=chip;}
            NSString *identity=diskFingerprint(serial,model,d[@"capacity"]);
            if(identity)d[@"identity"]=identity;
        }
        if(inside&&smart){
            if(health||!cache[key])cache[key]=readSmart(smart)?:NSNull.null;
            if(cache[key]!=NSNull.null)d[@"health"]=cache[key];
        }
        [result addObject:d];
        if(smart)IOObjectRelease(smart);
        if(child)IOObjectRelease(child);
        IOObjectRelease(driver);
    }
    IOObjectRelease(it);
    return result;
}
static NSDictionary *memorySummary(void){
    vm_statistics64_data_t stats={0};
    mach_msg_type_number_t count=HOST_VM_INFO64_COUNT;
    mach_port_t host=mach_host_self();
    kern_return_t status=host_statistics64(host,HOST_VM_INFO64,(host_info64_t)&stats,&count);
    mach_port_deallocate(mach_task_self(),host);
    struct xsw_usage swap={0}; size_t len=sizeof(swap);
    NSMutableDictionary *m=[NSMutableDictionary new];
    if(status==KERN_SUCCESS){
        m[@"out"]=@(stats.swapouts);m[@"input"]=@(stats.swapins);
        // Estimate active physical use, excluding file cache and purgeable anonymous pages.
        uint64_t page=vm_page_size;
        uint64_t anon=stats.internal_page_count>stats.purgeable_count?
            (uint64_t)(stats.internal_page_count-stats.purgeable_count)*page:0;
        uint64_t wired=(uint64_t)stats.wire_count*page;
        uint64_t compressed=(uint64_t)stats.compressor_page_count*page;
        uint64_t total=NSProcessInfo.processInfo.physicalMemory;
        if(total&&anon+wired+compressed<=total){
            m[@"physical"]=@(total);m[@"anon"]=@(anon);m[@"wired"]=@(wired);m[@"compressed"]=@(compressed);
            m[@"inUse"]=@(anon+wired+compressed);
        }
    }
    if(!sysctlbyname("vm.swapusage",&swap,&len,NULL,0)&&swap.xsu_total>=swap.xsu_used){
        m[@"used"]=@(swap.xsu_used);
        m[@"allocated"]=@(swap.xsu_total);
    }
    int pressure=0;len=sizeof(pressure);
    if(!sysctlbyname("kern.memorystatus_vm_pressure_level",&pressure,&len,NULL,0)&&
       (pressure==1||pressure==2||pressure==4))m[@"pressure"]=@(pressure);
    return m;
}
// Examine only descriptor metadata. Do not open the files or save names, paths, argv or environment.
static NSString *kind(NSString *path){
    NSString *p=path.lowercaseString;
    if([p hasSuffix:@"-wal"]||[p hasSuffix:@"-journal"])return @"wal";
    if([p containsString:@"/cache/"]||[p containsString:@"/caches/"]||[p containsString:@"/code cache/"]||[p containsString:@"/gpucache/"])return @"cache";
    if([p containsString:@"/leveldb/"]||[p containsString:@"/indexeddb/"]||[p hasSuffix:@".db"]||[p hasSuffix:@".sqlite"])return @"db";
    if([p containsString:@"/logs/"]||[p hasSuffix:@".log"])return @"log";
    if([p hasSuffix:@".jsonl"]||[p hasSuffix:@".ndjson"])return @"jsonl";
    if([p containsString:@"/.build/"]||[p containsString:@"/deriveddata/"]||[p containsString:@"/target/debug/"])return @"build";
    if([p containsString:@"/private/var/folders/"]||[p containsString:@"/tmp/"])return @"tmp";
    return @"file";
}
static NSArray *hints(int pid,long long since){
    static dev_t dataDev;
    if(!dataDev){struct stat s;if(!stat("/System/Volumes/Data",&s))dataDev=s.st_dev;}
    if(!dataDev)return @[];
    struct proc_fdinfo fds[768];
    int n=proc_pidinfo(pid,PROC_PIDLISTFDS,0,fds,sizeof(fds));
    NSMutableOrderedSet *matches=[NSMutableOrderedSet new];
    int inspected=0;
    for(int i=0;i<n/(int)sizeof(*fds)&&inspected<120;i++){
        if(fds[i].proc_fdtype!=PROX_FDTYPE_VNODE)continue;
        inspected++;
        struct vnode_fdinfowithpath v={0};
        if(proc_pidfdinfo(pid,fds[i].proc_fd,PROC_PIDFDVNODEPATHINFO,&v,sizeof(v))!=sizeof(v))continue;
        struct vinfo_stat st=v.pvip.vip_vi.vi_stat;
        if(!(v.pfi.fi_openflags&2)||!S_ISREG(st.vst_mode)||st.vst_dev!=(uint32_t)dataDev)continue;
        long long modified=st.vst_mtime*1000+st.vst_mtimensec/1000000;
        if(modified<since||modified>now())continue;
        v.pvip.vip_path[MAXPATHLEN-1]=0;
        [matches addObject:kind([NSString stringWithUTF8String:v.pvip.vip_path]?:@"")];
    }
    return matches.array;
}
static NSString *bundleName(NSString *path){
    NSRange r=[path rangeOfString:@".app/Contents/"];
    if(r.location!=NSNotFound)return [path substringToIndex:r.location].lastPathComponent;
    return @"";
}
static NSDictionary *processes(BOOL inspect, long long since,NSMutableDictionary *visibility){
    // Recheck names on every new write, exec name change, PID reuse and
    // periodically for idle processes. Keep labels only, never paths or argv.
    static NSDictionary *last,*labels;
    static long long refreshed;
    long long t=now();
    if(!since||t<refreshed||t-refreshed>=60000){labels=nil;refreshed=t;}
    NSMutableDictionary *nextLabels=[NSMutableDictionary new];
    NSMutableDictionary *raw=[NSMutableDictionary new],*values=[NSMutableDictionary new];
    int capacity=proc_listallpids(NULL,0)+256;
    if(capacity<1||capacity>200000)return @{};
    int *pids=calloc(capacity,sizeof(int));
    if(!pids)return @{};
    int count=proc_listallpids(pids,capacity*sizeof(int));
    int denied=0,kernelDenied=0;
    NSMutableArray *busy=[NSMutableArray new];
    for(int i=0;i<count&&i<capacity;i++){
        int pid=pids[i];
        struct rusage_info_v4 u={0};
        if(pid<0)continue;
        if(proc_pid_rusage(pid,RUSAGE_INFO_V4,(rusage_info_t*)&u)){
            if(errno==EPERM||errno==EACCES){denied++;if(!pid)kernelDenied=1;}
            continue;
        }
        NSString *key=[NSString stringWithFormat:@"%d-%llu",pid,u.ri_proc_start_abstime];
        struct proc_bsdshortinfo b={0};
        BOOL gotInfo=proc_pidinfo(pid,PROC_PIDT_SHORTBSDINFO,0,&b,sizeof(b))==sizeof(b);
        b.pbsi_comm[sizeof(b.pbsi_comm)-1]=0;
        NSString *comm=gotInfo?[NSString stringWithUTF8String:b.pbsi_comm]:nil;
        NSArray *prev=last[key],*cached=labels[key];
        NSString *exe=nil,*app=nil;
        if(cached&&prev&&[comm isEqual:cached[0]]&&u.ri_diskio_byteswritten==[prev[1] unsignedLongLongValue]){
            exe=cached[1];app=cached[2];nextLabels[key]=cached;
        }else{
            char name[256]={0},buf[PROC_PIDPATHINFO_MAXSIZE]={0};
            if(proc_name(pid,name,sizeof(name)-1)<=0){if(!pid)strcpy(name,"kernel_task");else if(!comm.length)continue;else strlcpy(name,comm.UTF8String,sizeof(name));}
            exe=[NSString stringWithUTF8String:name];if(!exe.length)continue;
            NSString *path=proc_pidpath(pid,buf,sizeof(buf))>0?[NSString stringWithUTF8String:buf]:nil;
            app=path.length?bundleName(path):@"";
            BOOL cli=[path containsString:@"/.local/share/claude/versions/"];
            if(path.lastPathComponent.length&&!cli)exe=path.lastPathComponent;
            if(!app.length&&[@[@"claude",@"codex",@"agy",@"gemini",@"ollama",@"cursor-agent",@"claude-code"] containsObject:exe.lowercaseString])app=exe;
            if(!app.length&&cli){app=@"claude";exe=@"claude";}
            if(comm.length&&u.ri_proc_start_abstime)nextLabels[key]=@[comm,exe,app];
        }
        NSMutableDictionary *entry=[@{@"key":key,@"pid":@(pid),@"pp":@(b.pbsi_ppid),@"name":exe,@"app":app,@"b":@(u.ri_diskio_byteswritten),@"mem":@(u.ri_phys_footprint),@"start":@(u.ri_proc_start_abstime)} mutableCopy];
        raw[@(pid)]=entry;
        if(inspect&&since&&prev&&u.ri_diskio_byteswritten>[prev[1] unsignedLongLongValue]){
            entry[@"inc"]=@(u.ri_diskio_byteswritten-[prev[1] unsignedLongLongValue]);[busy addObject:entry];
        }
    }
    free(pids);
    [busy sortUsingDescriptors:@[[NSSortDescriptor sortDescriptorWithKey:@"inc" ascending:NO]]];
    for(NSUInteger i=0;i<MIN(10,busy.count);i++){
        NSMutableDictionary *e=busy[i];
        e[@"hint"]=hints([e[@"pid"] intValue],since);
    }
    for(NSDictionary *e in raw.allValues){
        NSDictionary *parent=e;
        NSString *owner=e[@"app"],*relation=owner.length?@"app":@"process";
        for(int j=0;j<10&&!owner.length;j++){
            parent=raw[parent[@"pp"]];
            if(!parent||[parent[@"start"] unsignedLongLongValue]>[e[@"start"] unsignedLongLongValue])break;
            if([parent[@"app"] length]){owner=parent[@"app"];relation=@"parent";}
        }
        if(!owner.length)owner=e[@"name"];
        if([owner isEqual:@"claude"])owner=@"Claude Code";
        if([owner isEqual:@"codex"])owner=@"Codex CLI";
        if([owner isEqual:@"agy"])owner=@"Antigravity CLI";
        values[e[@"key"]]=@[owner,e[@"b"],e[@"name"],relation,e[@"mem"],e[@"hint"]?:@[],e[@"pid"]];
    }
    visibility[@"seen"]=@(MAX(0,MIN(count,capacity)));
    visibility[@"read"]=@(values.count);
    visibility[@"denied"]=@(denied);
    visibility[@"kernelDenied"]=@(kernelDenied);
    labels=nextLabels;last=values;
    return values;
}
static NSDictionary *systemContext(void){
    NSMutableDictionary *d=[NSMutableDictionary new];
    static NSDictionary *machine;
    if(!machine)machine=@{@"model":systemLabel("hw.model")?:@"",@"chip":systemLabel("machdep.cpu.brand_string")?:@""};
    d[@"machine"]=machine;
    struct timeval boot={0};size_t size=sizeof(boot);
    int mib[2]={CTL_KERN,KERN_BOOTTIME};
    if(!sysctl(mib,2,&boot,&size,NULL,0)&&boot.tv_sec>0)
        d[@"boot"]=@(boot.tv_sec*1000LL+boot.tv_usec/1000);
    const char *mount="/System/Volumes/Data";
    struct statfs v;struct stat s;
    if(!statfs(mount,&v)&&v.f_bsize&&v.f_blocks&&v.f_bavail<=v.f_blocks){
        d[@"volume"]=@((uint64_t)v.f_bsize*v.f_blocks);
        d[@"available"]=@((uint64_t)v.f_bsize*v.f_bavail);
    }
    if(!stat(mount,&s)&&s.st_birthtimespec.tv_sec>0)
        d[@"created"]=@(s.st_birthtimespec.tv_sec*1000LL);
    return d;
}
static NSDictionary *reading(BOOL fresh, BOOL inspect, long long since){
    NSArray *all=disks(fresh);
    long long t=now();
    NSMutableArray *internal=[NSMutableArray new],*other=[NSMutableArray new];
    for(NSDictionary *d in all){if([d[@"internal"] boolValue])[internal addObject:d];else [other addObject:d];}
    NSMutableDictionary *visibility=[NSMutableDictionary new];
    NSDictionary *processSample=processes(inspect,since,visibility);
    return @{@"visibility":visibility,@"type":@"sample",@"t":@(t),@"drives":internal,@"other":other,@"mem":memorySummary(),@"system":systemContext(),
             @"procs":processSample,@"ticks":@(mach_absolute_time())};
}
