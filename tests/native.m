#import <Cocoa/Cocoa.h>
#import <assert.h>
#import "../Lamp.h"
#import "../Store.h"
#import "../Sensors.h"
#import "../Power.h"
int main(void){@autoreleasepool{
    Lamp lamp={0};
    NSDictionary *memory=memorySummary();
    lampRead(&lamp,now(),memory[@"out"],vm_page_size);
    pressureRead(&lamp,now(),[memory[@"pressure"]intValue]);
    assert(lamp.color==Unknown&&lamp.bytes==0);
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
