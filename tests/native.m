#import <Cocoa/Cocoa.h>
#import <assert.h>
#import "../Lamp.h"
#import "../Store.h"
#import "../Sensors.h"
#import "../Power.h"
int main(void){@autoreleasepool{
    Lamp lamp={0};const long long cap=384*1048576LL;
    lampRead(&lamp,0,@100,16384,cap);assert(lamp.color==Unknown);
    lampRead(&lamp,5000,@100,16384,cap);assert(lamp.color==Green);
    lampRead(&lamp,10000,@101,16384,cap);assert(lamp.color==Orange);
    lampRead(&lamp,15000,@24675,16384,cap);assert(lamp.color==Orange);
    lampRead(&lamp,20000,@24676,16384,cap);assert(lamp.color==Red&&lamp.bytes==cap);
    lampRead(&lamp,21000,@24676,16384,cap);
    assert(lamp.color==Green&&lamp.above&&lamp.bytes==cap&&lamp.added==0&&lamp.step==1000);
    for(int i=5;i<=17;i++)lampRead(&lamp,i*5000,@24676,16384,cap);
    assert(lamp.color==Green);
    lampRead(&lamp,90000,@0,16384,cap);assert(lamp.color==Unknown);
    lampRead(&lamp,190000,@40000,16384,cap);assert(lamp.color==Unknown);
    lampRead(&lamp,195000,nil,16384,cap);assert(lamp.color==Unknown);
    lampRead(&lamp,200000,@100,4096,cap);lampRead(&lamp,205000,@98404,4096,cap);assert(lamp.color==Red);
    lamp=(Lamp){0};
    for(int i=0;i<=140;i++)lampRead(&lamp,i*1000,@(i),4096,cap);
    assert(lamp.span==60000&&lamp.color==Orange&&lamp.added==4096&&lamp.bytes==60*4096);
    lampRead(&lamp,142000,@140,4096,cap);
    assert(lamp.color==Green&&lamp.step==2000&&lamp.bytes>0);
    lampRead(&lamp,143000,@0,4096,cap);assert(lamp.color==Unknown&&!lamp.bytes);
    lampRead(&lamp,144000,@0,4096,cap);assert(lamp.color==Green);
    assert(planFor(NO,NO).memory==2&&planFor(NO,NO).disk==30);
    assert(planFor(YES,NO).memory==1&&planFor(YES,NO).disk==5);
    assert(planFor(NO,YES).memory==1&&planFor(NO,YES).disk==3);
    assert(planFor(YES,YES).disk==3);
    NSDictionary *chip=flashLabels(@{@"vendor-name":@" Example  ",@"nand-marketing-name":@"tlc_demo ",
         @"default-bits-per-cell":@3,@"controller-unique-id":@"not-for-export",@"Serial Number":@"private"});
    assert([chip[@"vendor"]isEqual:@"Example"]&&[chip[@"type"]isEqual:@"tlc_demo"]&&chip.count==3);
    assert(flashLabels(@{@"vendor-name":@4,@"default-bits-per-cell":@8}).count==0);
    assert(!hardwareLabel(@"  ")&&!hardwareLabel(@"bad\nlabel"));
    assert(diskFingerprint(@"000000",@"Unknown",@1)==nil);
    assert(![diskFingerprint(@"sample-A",@"Same model",@1000)isEqual:diskFingerprint(@"sample-B",@"Same model",@1000)]);
    assert([diskFingerprint(@"sample-A",@"Same model",@1000)isEqual:diskFingerprint(@"sample-A",@"Same model",@1000)]);
    assert([bundleName(@"/Applications/Example.app/Contents/MacOS/Example") isEqual:@"Example"]);
    assert([kind(@"/example/data.db-wal") isEqual:@"wal"]);
    assert([cleanID(NULL,(const unsigned char*)"application.org.example.Tool.12345.67890") isEqual:@"org.example.Tool"]);
    assert([cleanID(NULL,(const unsigned char*)"/example/private") isEqual:@"unknown"]);
    NSString *dir=[NSFileManager.defaultManager.currentDirectoryPath stringByAppendingPathComponent:@"TestRecords"];
    assert(![NSFileManager.defaultManager fileExistsAtPath:dir]);
    assert(loadStore(dir).count==0);
    NSDictionary *change=@{@"cutoff":@0,@"rows":@{@"1":@{@"t":@1,@"b":@123}},@"meta":@{@"version":@2}};
    assert(checkpoint(change));closeStore();
    assert([loadStore(dir)[@"rows"][@"1"][@"b"]intValue]==123);
    assert(checkpoint(@{@"cutoff":@2,@"rows":@{},@"meta":@{@"version":@2}}));closeStore();
    assert([loadStore(dir)[@"rows"] count]==0);closeStore();
    puts("燈號、程式辨認、紀錄讀寫測試通過");
}return 0;}
