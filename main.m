#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <JavaScriptCore/JavaScriptCore.h>
#import <CoreServices/CoreServices.h>
#import <UserNotifications/UserNotifications.h>
#import <ServiceManagement/ServiceManagement.h>
#import "Language.h"
#import "Store.h"
#import "Sensors.h"
#import "Power.h"
#import "Lamp.h"

#ifdef QA
static BOOL previewMode;
static long long previewTime;
#endif
static NSWindow *window;
static NSPanel *infoPanel;
static NSDictionary *pendingDraft,*pendingSample;
static WKWebView *web;
static BOOL wantsRange,wantsMemory;
static NSDictionary *loadState;
static NSNumber *pendingEvent;
#ifdef QA
static int qaFullCount,qaMemoryCount,qaSaveCount;
#endif
static NSStatusItem *item;

static JSContext *js;
static NSDictionary *model,*prefs;
static NSString *folder,*pendingPage,*feedback;
static FSEventStreamRef stream;
static BOOL ready,running,busy,loading,saveFailed,locked,sleeping,finished,notificationDenied;
static long long since,lastRead,lastSmart,lastImport;
static int generation=0,importGeneration=0;
static Lamp lamp;
static NSDictionary *liveMemory;
static NSTimer *pulse;
static long long lastHints;
static SamplingPlan currentPlan(void);
static void reschedule(void);
static dispatch_queue_t worker;
static NSDictionary *sendPacket(NSDictionary *p);
static void sample(BOOL manual);
static void refreshPower(void);
static void updateLamp(void);
static void presentLoad(void);
static JSValue *displayName;
static NSString *writerTitle(NSString *key){
    if(!key.length||!displayName)return key;
    JSValue *label=[displayName callWithArguments:@[key]];
    return label.isString?label.toString:key;
}
static NSString *statusTitle(void);
static void render(void);
#import "QuickPanel.h"
static void evaluate(NSString *fn,NSDictionary *arg);
static NSMutableSet *sentIcons;
static void supplyIcons(NSArray *keys){
    if(!ready||!web)return;
    NSMutableDictionary *result=[NSMutableDictionary new];
    for(id name in keys){
        if(![name isKindOfClass:NSString.class]||[sentIcons containsObject:name]||[name length]>160)continue;
        NSImage *image=processImage(name);
        if(image){
            NSString *url=pngURL(image,56);
            if(url){result[name]=url;[sentIcons addObject:name];}
        }
        if(result.count>=24)break;
    }
    if(result.count)evaluate(@"receiveIcons",result);
}
static NSString *resource(NSString *name){
    return [NSString stringWithContentsOfFile:[NSBundle.mainBundle.resourcePath stringByAppendingPathComponent:name] encoding:NSUTF8StringEncoding error:NULL];
}
// Share the process catalogue with the native popover, even without WebKit.
static void loadWriterNames(void){
    NSString *program=[NSString stringWithFormat:@"(function(nativeEnglish){%@\n%@\nreturn k=>bio(k).title;})",resource(@"language.js"),resource(@"sources.js")];
    JSValue *factory=[js evaluateScript:program];
    displayName=[factory callWithArguments:@[@(useEnglish)]];
}
static NSString *dashboard(void){
    NSString *html=resource(@"dashboard.html");
    return useEnglish?[html stringByReplacingOccurrencesOfString:@"lang=\"zh-Hant-TW\"" withString:@"lang=\"en\""]:html;
}
static void evaluate(NSString *fn,NSDictionary *arg){
    if(!ready||!web||![NSJSONSerialization isValidJSONObject:arg])return;
    NSData *data=[NSJSONSerialization dataWithJSONObject:arg options:0 error:NULL];
    if(!data)return;
    NSString *s=[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    [web evaluateJavaScript:[NSString stringWithFormat:@"%@(%@)",fn,s] completionHandler:nil];
}
static BOOL mainVisible(void){
    return web&&window.visible&&!window.miniaturized&&!NSApp.hidden;
}
static SamplingPlan currentPlan(void){
    SamplingPlan plan=planFor(mainVisible(),quickPanel.shown&&quickPanel.contentViewController.view.window.visible);
    if([loadState[@"fast"]boolValue]||lamp.warningStart)plan.disk=MIN(plan.disk,5);
    return plan;
}
static void reschedule(void){
#ifdef QA
    if(previewMode)return;
#endif
    int seconds=running&&!sleeping&&!finished?currentPlan().memory:0;
    if(pulse.valid&&pulse.timeInterval==seconds)return;
    [pulse invalidate];pulse=nil;
    if(!seconds)return;
    pulse=[NSTimer timerWithTimeInterval:seconds target:NSApp.delegate selector:@selector(tick:) userInfo:nil repeats:YES];
    pulse.tolerance=.08*seconds;
    [NSRunLoop.mainRunLoop addTimer:pulse forMode:NSRunLoopCommonModes];
}
static NSDictionary *lampModel(BOOL chart){
    SamplingPlan plan=currentPlan();
    NSMutableArray *changes=[NSMutableArray new];
    if(chart)for(int i=1;i<lamp.n;i++){
        Mark a=lamp.samples[i-1],b=lamp.samples[i];
        [changes addObject:@[@(a.t),@(b.t),@((b.pages-a.pages)*vm_page_size)]];
    }
    return @{@"level":@(lamp.color),@"text":statusTitle(),@"reason":loadState[@"reason"]?:@"",
             @"memory":liveMemory?:@{},@"points":changes,@"every":@(plan.memory),@"diskEvery":@(plan.disk),
             @"added":@(lamp.added),@"step":@(lamp.step),@"bytes":@(lamp.bytes),@"seconds":@(llround(lamp.span/1000.)),@"red":prefs[@"red"]?:@384};
}
static void render(void){
    if(quickPanel.shown)[(SSDPeek*)quickPanel.contentViewController.view refresh];
    if(!ready||!model[@"range"])return;
    NSMutableDictionary *v=[model mutableCopy];
    v[@"lamp"]=lampModel(wantsMemory);v[@"ramBytes"]=@(NSProcessInfo.processInfo.physicalMemory);v[@"pageSize"]=@(vm_page_size);
    v[@"saveFailed"]=@(saveFailed||locked);v[@"watching"]=@(stream!=NULL);
    v[@"importing"]=@(loading);v[@"denied"]=@(notificationDenied);
    v[@"login"]=@(SMAppService.mainAppService.status);
    if(feedback)v[@"feedback"]=feedback;
    v[@"language"]=languageMode;
    v[@"location"]=[@"~/Library/Application Support/" stringByAppendingString:recordDir.lastPathComponent];
#ifdef QA
    if(previewMode){
        v[@"location"]=@"~/Library/Application Support/Mac SSD Wear";
        v[@"login"]=@0;
    }
#endif
    if(pendingDraft){v[@"draft"]=pendingDraft;pendingDraft=nil;}
    if(pendingEvent){v[@"eventID"]=pendingEvent;pendingEvent=nil;}
    if(pendingPage)v[@"jump"]=pendingPage;
    if(pendingSource||pendingSample){
        if(pendingSource)v[@"writer"]=pendingSource;
        if(pendingSample)v[@"writerSample"]=pendingSample;
        pendingSample=nil;pendingSource=nil;
    }
    evaluate(@"render",v);feedback=nil;pendingPage=nil;
}
static BOOL localFolder(NSString *path){
    if(!path.length||![path hasPrefix:@"/"]||[path hasPrefix:@"/Volumes/"]||[path hasPrefix:@"/Network/"])return NO;
    NSString *resolved=path.stringByResolvingSymlinksInPath;
    if([resolved hasPrefix:@"/Volumes/"]||[resolved hasPrefix:@"/Network/"])return NO;
    struct stat s,d;
    return !stat("/System/Volumes/Data",&d)&&!stat(resolved.fileSystemRepresentation,&s)&&S_ISDIR(s.st_mode)&&s.st_dev==d.st_dev;
}
static void changes(ConstFSEventStreamRef src,void *ctx,size_t count,void *paths,const FSEventStreamEventFlags flags[],const FSEventStreamEventId ids[]){
    if(!running||src!=stream)return;
    @autoreleasepool{
        NSMutableArray *files=[NSMutableArray new];BOOL dropped=count>2048;
        NSString *prefix=[folder stringByAppendingString:@"/"];
        for(size_t i=0;i<MIN(count,2048);i++){
            if(flags[i]&(kFSEventStreamEventFlagMustScanSubDirs|kFSEventStreamEventFlagUserDropped|kFSEventStreamEventFlagKernelDropped|kFSEventStreamEventFlagRootChanged))dropped=YES;
            if(!(flags[i]&kFSEventStreamEventFlagItemIsFile))continue;
            const char *path=((char**)paths)[i];NSString *s=[NSString stringWithUTF8String:path];
            if(![s hasPrefix:prefix]||[s hasPrefix:recordDir])continue;
            struct stat st;
            if(!lstat(path,&st)&&S_ISREG(st.st_mode)){
                long long born=st.st_birthtimespec.tv_sec*1000LL+st.st_birthtimespec.tv_nsec/1000000;
                [files addObject:@[s,@(st.st_size),@(born)]];
            }else [files addObject:@[s,@(-1),@0]];
        }
        if(files.count||dropped)sendPacket(@{@"type":@"files",@"files":files,@"since":@(since),@"dropped":@(dropped)});
    }
}
static void stopWatch(void){
    if(stream){FSEventStreamStop(stream);FSEventStreamInvalidate(stream);FSEventStreamRelease(stream);stream=NULL;}
}
static void watch(void){
    stopWatch();
    if(!running||!localFolder(folder)||[folder isEqual:@"/"])return;
    since=now();
    stream=FSEventStreamCreate(NULL,changes,NULL,(__bridge CFArrayRef)@[folder],kFSEventStreamEventIdSinceNow,2,
               kFSEventStreamCreateFlagFileEvents|kFSEventStreamCreateFlagNoDefer|kFSEventStreamCreateFlagWatchRoot);
    if(stream){
        FSEventStreamSetDispatchQueue(stream,dispatch_get_main_queue());
        if(!FSEventStreamStart(stream)){FSEventStreamInvalidate(stream);FSEventStreamRelease(stream);stream=NULL;}
    }
}
static void notify(NSString *message){
#ifndef QA
    UNMutableNotificationContent *c=[UNMutableNotificationContent new];c.title=ProductName;c.body=message;
    UNNotificationRequest *r=[UNNotificationRequest requestWithIdentifier:NSUUID.UUID.UUIDString content:c trigger:nil];
    [UNUserNotificationCenter.currentNotificationCenter addNotificationRequest:r withCompletionHandler:^(NSError *e){
        if(e)dispatch_async(dispatch_get_main_queue(),^{notificationDenied=YES;render();});
    }];
#endif
}
static NSDictionary *sendPacket(NSDictionary *packet){
    if(!js||locked||finished)return nil;
    NSMutableDictionary *p=[packet mutableCopy];
#ifdef QA
    if(previewMode&&!p[@"t"])p[@"t"]=@(previewTime);
#endif
    if(!p[@"t"])p[@"t"]=@(now());
    p[@"english"]=@(useEnglish);
    p[@"panel"]=@(quickPanel.shown||[p[@"type"]isEqual:@"peek"]);
    if([p[@"type"]isEqual:@"sample"]){
        long long time=[p[@"t"]longLongValue];
        p[@"pageSize"]=@(vm_page_size);
        p[@"warningMs"]=@(lamp.warningStart?MAX(0,time-lamp.warningStart):0);
        p[@"criticalMs"]=@(lamp.criticalStart?MAX(0,time-lamp.criticalStart):0);
    }
    BOOL show=mainVisible()||[p[@"type"] isEqual:@"display"]||[p[@"type"] isEqual:@"query"];
    p[@"hidden"]=@(!show&&!quickPanel.shown&&![p[@"type"] isEqual:@"peek"]);
    p[@"compact"]=@(!show&&![p[@"hidden"] boolValue]);
    p[@"light"]=@(!wantsRange);
    js.exception=nil;
    NSDictionary *r=[[js[@"monitorEvent"] callWithArguments:@[p]] toDictionary];
    if(!r||js.exception){
#ifdef QA
        NSLog(UI(@"失敗 %@",@"Failed %@"),js.exception);exit(24);
#endif
locked=YES;running=NO;stopWatch();render();return nil;}
    if([r[@"skip"] boolValue])return r;
    if(r[@"save"]){
        saveFailed=!checkpoint(r[@"save"]);
#ifdef QA
        if(!saveFailed)qaSaveCount++;
#endif
        [js[@"monitorEvent"] callWithArguments:@[@{@"type":@"ack",@"t":p[@"t"],@"ok":@(!saveFailed)}]];
    }
    BOOL changed=running!=[r[@"enabled"] boolValue]||![folder isEqual:r[@"folder"]];
    running=[r[@"enabled"] boolValue];folder=r[@"folder"];prefs=r[@"cfg"];
    if(changed||[p[@"type"] isEqual:@"clear"])watch();
    if(r[@"load"]){loadState=r[@"load"];presentLoad();}
    if([r[@"notice"] isKindOfClass:NSString.class])notify(r[@"notice"]);
    if(r[@"view"]){model=r[@"view"];render();}
    return r;
}
static NSString *statusTitle(void){
    if(!running)return UI(@"已暫停監測",@"Paused");
    if(!lamp.color)return UI(@"讀取中",@"Checking");
    if([loadState[@"recovering"]boolValue])return UI(@"負載回落中",@"Load easing");
    return loadState[@"text"]?:UI(@"讀取中",@"Checking");
}
static void presentLoad(void){
    lamp.color=running&&!sleeping?(LampColor)[loadState[@"level"]intValue]:Unknown;
    if(statusDot.level!=lamp.color){statusDot.level=lamp.color;statusDot.needsDisplay=YES;}
    BOOL unread=[loadState[@"unread"]boolValue];
    if(statusDot.unread!=unread){statusDot.unread=unread;statusDot.needsDisplay=YES;}
    NSString *text=statusTitle();
    if(![item.button.toolTip isEqual:text]){
        item.button.toolTip=text;
        [item.button setAccessibilityLabel:[@"Mac SSD Wear · " stringByAppendingString:text]];
    }
}
static void updateLamp(void){
    long long t=now();
    if(!running||sleeping){lamp=(Lamp){0};liveMemory=nil;}
    else{
        liveMemory=memorySummary();
#ifdef QA
        qaMemoryCount++;
#endif
        lampRead(&lamp,t,liveMemory[@"out"],vm_page_size);
        pressureRead(&lamp,t,[liveMemory[@"pressure"]intValue]);
    }
    if(lastRead&&(t<lastRead||t-lastRead>45000))loadState=nil;
    presentLoad();
    if(quickPanel.shown)quickPanel.contentViewController.view.needsDisplay=YES;
    if(mainVisible())evaluate(@"paintLamp",lampModel(wantsMemory));
}
static void restart(void){
    generation++;lastRead=0;lastSmart=0;lamp=(Lamp){0};loadState=nil;updateLamp();reschedule();
}
static void sample(BOOL manual){
#ifdef QA
    if(previewMode)return;
#endif
    if(!running||busy||sleeping||locked||finished)return;
    int seq=generation;busy=YES;
    BOOL fresh=manual||now()-lastSmart>=300000||now()<lastSmart;
    BOOL inspect=[prefs[@"hints"] boolValue]&&(manual||now()-lastHints>=14500||now()<lastHints);
    if(inspect)lastHints=now();
    long long previous=lastRead;
    dispatch_async(worker,^{@autoreleasepool{
        NSDictionary *packet=reading(fresh,inspect,previous);
        dispatch_async(dispatch_get_main_queue(),^{
            busy=NO;if(finished||seq!=generation||!running||sleeping)return;
            if(fresh)lastSmart=now();
            lastRead=[packet[@"t"] longLongValue];
#ifdef QA
            qaFullCount++;
#endif
            sendPacket(packet);
        });
    }});
}
static void refreshPower(void){
    if(loading||finished||locked||![prefs[@"imports"] boolValue])return;
    loading=YES;int seq=importGeneration;lastImport=now();render();
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY,0),^{@autoreleasepool{
        NSMutableDictionary *p=[powerLog() mutableCopy];p[@"type"]=@"import";
        dispatch_async(dispatch_get_main_queue(),^{
            loading=NO;
            if(!finished&&seq==importGeneration&&[prefs[@"imports"] boolValue]){
                sendPacket(p);
                dispatch_async(dispatch_get_main_queue(),^{
                    if(!finished&&js)JSGarbageCollect(js.JSGlobalContextRef);
                });
            }
            else render();
        });
    }});
}
static void message(NSString *title,NSString *details){
    NSAlert *a=[NSAlert new];a.icon=driveMark();a.messageText=title;a.informativeText=details;[a addButtonWithTitle:UI(@"好",@"OK")];[a runModal];
}
@interface WearPanelBody:NSView
@end
@implementation WearPanelBody
-(void)drawRect:(NSRect)rect{[NSColor.windowBackgroundColor setFill];NSRectFill(self.bounds);}
@end
@interface Monitor:NSObject<NSApplicationDelegate,NSWindowDelegate,NSPopoverDelegate,WKScriptMessageHandler,WKNavigationDelegate,UNUserNotificationCenterDelegate>
@end
#ifdef QA
#import "tests/QA.h"
#endif
@implementation Monitor
-(void)openProject:(NSButton*)b{
    [NSWorkspace.sharedWorkspace openURL:webLocation(b.tag==1)];
}
-(void)showInformation:(BOOL)version{
    if(quickPanel.shown)[quickPanel close];
    [infoPanel close];
    CGFloat height=version?378:330;
    infoPanel=[[NSPanel alloc]initWithContentRect:NSMakeRect(0,0,410,height)
        styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable backing:NSBackingStoreBuffered defer:NO];
    infoPanel.title=version?UI(@"版本資訊",@"Version Information"):UI(@"關於 Mac SSD Wear",@"About Mac SSD Wear");
    infoPanel.releasedWhenClosed=NO;
    infoPanel.hidesOnDeactivate=NO;
    infoPanel.becomesKeyOnlyIfNeeded=NO;
    NSView *box=[[WearPanelBody alloc]initWithFrame:NSMakeRect(0,0,410,height)];infoPanel.contentView=box;
    NSImageView *mark=[[NSImageView alloc]initWithFrame:NSMakeRect(149,height-119,112,110)];
    mark.image=driveMark();mark.imageScaling=NSImageScaleProportionallyUpOrDown;
    [box addSubview:mark];
    void(^line)(NSString*,CGFloat,CGFloat,NSFontWeight,BOOL)=^(NSString *s,CGFloat top,CGFloat pt,NSFontWeight weight,BOOL muted){
        NSTextField *text=[NSTextField labelWithString:s];
        text.alignment=NSTextAlignmentCenter;text.font=[NSFont systemFontOfSize:pt weight:weight];
        text.textColor=muted?NSColor.secondaryLabelColor:NSColor.labelColor;
        text.frame=NSMakeRect(12,height-top-pt-8,386,pt+8);
        [box addSubview:text];
    };
    line(ProductName,117,23,NSFontWeightSemibold,NO);
    line([NSString stringWithFormat:UI(@"版本 %@（組建 %@）",@"Version %@ (build %@)"),releaseNumber(),buildNumber()],151,13,NSFontWeightRegular,YES);
    if(version){
        line(UI(@"繁體中文與英文介面",@"English and Traditional Chinese"),193,15,NSFontWeightMedium,NO);
        line(UI(@"macOS 13 以上 · Apple Silicon 與 Intel",@"macOS 13 or later · Apple Silicon and Intel"),222,13,NSFontWeightRegular,YES);
        line(UI(@"本機簽章，未經 Apple 公證",@"Locally signed · Not notarized by Apple"),246,13,NSFontWeightRegular,YES);
    }else{
        line(UI(@"開發者　Jason Chen",@"Developer  ·  Jason Chen"),190,15,NSFontWeightMedium,NO);
        line(UI(@"SSD 耗損、磁碟寫入與記憶體換出",@"SSD wear, write sources and memory swap"),218,13,NSFontWeightRegular,YES);
    }
    NSString *title=version?UI(@"GitHub 已發布版本 ↗",@"Published versions on GitHub ↗"):@"GitHub  ·  jason840709/Mac-SSD-Wear ↗";
    NSButton *link=[NSButton buttonWithTitle:title target:self action:@selector(openProject:)];
    link.bezelStyle=NSBezelStyleRounded;link.tag=version?1:0;link.toolTip=webLocation(version).absoluteString;
    link.frame=NSMakeRect(42,version?57:38,326,34);
    [box addSubview:link];
    line(@"MIT License",height-30,11,NSFontWeightRegular,YES);
    [infoPanel center];[infoPanel makeKeyAndOrderFront:nil];
}
-(void)aboutApp:(id)sender{[self showInformation:NO];}
-(void)versionInfo:(id)sender{[self showInformation:YES];}
-(void)populate:(NSMenu*)menu shortcut:(BOOL)shortcut{
    [menu addItemWithTitle:UI(@"關於 Mac SSD Wear",@"About Mac SSD Wear") action:@selector(aboutApp:) keyEquivalent:@""].target=self;
    [menu addItemWithTitle:UI(@"版本資訊…",@"Version Information…") action:@selector(versionInfo:) keyEquivalent:@""].target=self;
    [menu addItem:NSMenuItem.separatorItem];
    [menu addItemWithTitle:UI(@"設定…",@"Settings…") action:@selector(showSettings:) keyEquivalent:shortcut?@",":@""].target=self;
}
-(void)brandMenu:(id)sender{
    NSMenu *menu=[NSMenu new];[self populate:menu shortcut:NO];
    NSPoint point=NSMakePoint(12,web.flipped?68:web.bounds.size.height-68);
    [menu popUpMenuPositioningItem:nil atLocation:point inView:web];
}
-(void)applyLanguage:(NSDictionary*)request{
    NSString *choice=request[@"value"];
    if(![choice isKindOfClass:NSString.class]||![@[@"auto",@"en",@"zh-Hant"] containsObject:choice])return;
    [infoPanel close];if(quickPanel.shown)[quickPanel close];quickPanel=nil;
    chooseLanguage(choice);loadWriterNames();
#ifndef QA
    [NSUserDefaults.standardUserDefaults setObject:choice forKey:@"Language"];
#endif
    [self installMenus];
    feedback=nil;pendingPage=@"settings";ready=NO;wantsRange=wantsMemory=NO;
    if([request[@"draft"] isKindOfClass:NSDictionary.class])pendingDraft=request[@"draft"];
    [web loadHTMLString:dashboard() baseURL:nil];
    updateLamp();
}

-(void)installMenus{
    NSMenu *main=[NSMenu new],*app=[[NSMenu alloc]initWithTitle:ProductName];
    [main addItemWithTitle:@"" action:NULL keyEquivalent:@""].submenu=app;
    [self populate:app shortcut:YES];
    [app addItem:NSMenuItem.separatorItem];
    [app addItemWithTitle:UI(@"隱藏 Mac SSD Wear",@"Hide Mac SSD Wear") action:@selector(hide:) keyEquivalent:@"h"];
    [app addItemWithTitle:UI(@"關閉視窗",@"Close Window") action:@selector(performClose:) keyEquivalent:@"w"];
    [app addItemWithTitle:UI(@"結束 Mac SSD Wear",@"Quit Mac SSD Wear") action:@selector(terminate:) keyEquivalent:@"q"];
    NSMenu *edit=[[NSMenu alloc]initWithTitle:UI(@"編輯",@"Edit")];
    [main addItemWithTitle:UI(@"編輯",@"Edit") action:NULL keyEquivalent:@""].submenu=edit;
    [edit addItemWithTitle:UI(@"復原",@"Undo") action:@selector(undo:) keyEquivalent:@"z"];
    [edit addItemWithTitle:UI(@"剪下",@"Cut") action:@selector(cut:) keyEquivalent:@"x"];
    [edit addItemWithTitle:UI(@"複製",@"Copy") action:@selector(copy:) keyEquivalent:@"c"];
    [edit addItemWithTitle:UI(@"貼上",@"Paste") action:@selector(paste:) keyEquivalent:@"v"];
    [edit addItemWithTitle:UI(@"全選",@"Select All") action:@selector(selectAll:) keyEquivalent:@"a"];
    NSApp.mainMenu=main;
}
-(void)peek:(id)sender {
    // AppKit may keep isShown true until a closing transition completes,
    // even after the transient window is no longer on screen.
    if(quickPanel.shown&&quickPanel.contentViewController.view.window.visible){
        [quickPanel performClose:nil];return;
    }
    if(quickPanel.shown)quickPanel=nil;
    if(!quickPanel){
        quickPanel=[NSPopover new];quickPanel.behavior=NSPopoverBehaviorTransient;
        quickPanel.animates=NO;quickPanel.delegate=self;
        NSViewController *vc=[NSViewController new];vc.view=[[SSDPeek alloc]initWithTarget:self];
        quickPanel.contentViewController=vc;quickPanel.contentSize=vc.view.frame.size;
    }
    [(SSDPeek*)quickPanel.contentViewController.view prepare];
    sendPacket(@{@"type":@"peek"});
    [(SSDPeek*)quickPanel.contentViewController.view refresh];
    [quickPanel showRelativeToRect:item.button.bounds ofView:item.button preferredEdge:NSRectEdgeMinY];
    reschedule();
    if(running&&now()-lastRead>1000)sample(NO);
}
-(void)popoverDidClose:(NSNotification*)n{reschedule();}
-(void)windowDidMiniaturize:(NSNotification*)n{reschedule();}
-(void)windowDidDeminiaturize:(NSNotification*)n{[self resumeDisplay];}
-(void)applicationDidHide:(NSNotification*)n{reschedule();}
-(void)applicationDidUnhide:(NSNotification*)n{[self resumeDisplay];}
-(void)resumeDisplay{
    reschedule();
    if(!mainVisible())return;
    sendPacket(@{@"type":@"display"});
    if(running&&now()-lastRead>2000)sample(NO);
}
-(void)openDrive:(id)sender {pendingPage=@"health";[self show:nil];}
-(void)openLive:(id)sender {pendingPage=@"live";[self show:nil];}
-(void)openOverview:(id)sender {pendingPage=@"home";[self show:nil];}
-(void)openEvent:(id)sender{
    SSDPeek *panel=(SSDPeek*)quickPanel.contentViewController.view;
    if(!panel.eventMode&&panel.shownData){
        pendingSample=panel.shownData;pendingPage=@"live";[self show:nil];return;
    }
    NSDictionary *prior=model[@"prior"];
    if([prior isKindOfClass:NSDictionary.class]){
        pendingEvent=prior[@"t"];
        pendingPage=@"alerts";
        [self show:nil];
    }else{pendingPage=@"alerts";[self show:nil];}
}
-(void)openWriter:(NSButton*)sender {
    SSDPeek *panel=(SSDPeek *)quickPanel.contentViewController.view;
    if(panel.eventMode){[self openEvent:nil];return;}
    NSDictionary *shot=panel.shownData;
    if(![shot isKindOfClass:NSDictionary.class])return;
    pendingSample=shot;pendingSource=sender.identifier;pendingPage=@"live";[self show:nil];
}
-(void)show:(id)sender {
    if(quickPanel.shown)[quickPanel close];
    if(!web){
        WKWebViewConfiguration *cfg=[WKWebViewConfiguration new];
        cfg.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
        [cfg.userContentController addScriptMessageHandler:self name:@"monitor"];
        #ifdef QA
        if(@available(macOS 14.0,*))cfg.preferences.inactiveSchedulingPolicy=WKInactiveSchedulingPolicyNone;
#endif
        web=[[WKWebView alloc]initWithFrame:NSMakeRect(0,0,window.contentLayoutRect.size.width,window.contentLayoutRect.size.height) configuration:cfg];
        web.navigationDelegate=self;
        web.underPageBackgroundColor=NSColor.windowBackgroundColor;
        window.contentView=web;ready=NO;
        [web loadHTMLString:dashboard() baseURL:nil];
    }
#ifdef QA
    [window orderBack:nil];
#else
    [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
    [window makeKeyAndOrderFront:nil];
    if(@available(macOS 14.0,*)){[NSApp activate];}else [NSApp activateIgnoringOtherApps:YES];
#endif
    [self resumeDisplay];
}
-(void)showMemory:(id)sender {pendingPage=@"memory";[self show:nil];}
-(void)showSettings:(id)sender {pendingPage=@"settings";[self show:nil];}
-(void)windowWillClose:(NSNotification*)n {
    ready=NO;[web.configuration.userContentController removeScriptMessageHandlerForName:@"monitor"];
    web.navigationDelegate=nil;window.contentView=nil;web=nil;wantsRange=wantsMemory=NO;model=nil;reschedule();
    if(![prefs[@"background"] boolValue]){[NSApp terminate:nil];return;}
#ifndef QA
    [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
#endif
}
-(void)webViewWebContentProcessDidTerminate:(WKWebView*)sender {
    if(web==sender){ready=NO;[sender loadHTMLString:dashboard() baseURL:nil];}
}
-(void)webView:(WKWebView*)sender decidePolicyForNavigationAction:(WKNavigationAction*)action decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler{
    decisionHandler([action.request.URL.absoluteString isEqual:@"about:blank"]?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
}
-(void)tick:(id)sender {
    if(!running||sleeping)return;
    updateLamp();
    reschedule();
    if(!lastRead||now()-lastRead>=currentPlan().disk*1000-300||now()<lastRead)sample(NO);
    if([prefs[@"imports"] boolValue]&&now()-lastImport>=4*3600000)refreshPower();
}
-(void)toggle:(id)sender {
    sendPacket(@{@"type":@"toggle"});restart();
    if(running)sample(YES);
}
-(void)willSleep:(id)n {sleeping=YES;sendPacket(@{@"type":@"break"});restart();}
-(void)didWake:(id)n {sleeping=NO;restart();sample(YES);}
-(BOOL)applicationShouldHandleReopen:(NSApplication*)app hasVisibleWindows:(BOOL)visible {
    [self show:nil];return YES;
}
-(void)applicationWillTerminate:(id)n {
    stopWatch();if(!locked)sendPacket(@{@"type":@"quit"});finished=YES;reschedule();closeStore();
    [NSWorkspace.sharedWorkspace.notificationCenter removeObserver:self];
    if(item)[NSStatusBar.systemStatusBar removeStatusItem:item];
}
-(void)userNotificationCenter:(UNUserNotificationCenter*)center willPresentNotification:(UNNotification*)n withCompletionHandler:(void (^)(UNNotificationPresentationOptions))handler{
    handler(UNNotificationPresentationOptionBanner|UNNotificationPresentationOptionList);
}
-(void)userNotificationCenter:(UNUserNotificationCenter*)center didReceiveNotificationResponse:(UNNotificationResponse*)r withCompletionHandler:(void (^)(void))completion{
    dispatch_async(dispatch_get_main_queue(),^{pendingPage=@"alerts";[self show:nil];completion();});
}
-(void)userContentController:(WKUserContentController*)controller didReceiveScriptMessage:(WKScriptMessage*)messageObj{
    if(!messageObj.frameInfo.isMainFrame||messageObj.webView!=web)return;
    NSDictionary *m=messageObj.body;if(![m isKindOfClass:NSDictionary.class])return;
    NSString *op=m[@"type"];
    if([op isEqual:@"visibleRange"]){
        wantsRange=[m[@"active"]boolValue];wantsMemory=[m[@"memory"]boolValue];
        if(wantsMemory)evaluate(@"paintLamp",lampModel(YES));
        return;
    }
    if([op isEqual:@"query"])wantsRange=YES;
    if([op isEqual:@"reference"]&&[m[@"key"]isKindOfClass:NSString.class]){
        JSValue *ref=[js[@"driveSourceLink"]callWithArguments:@[m[@"key"]]];
        if(ref.isString){
            NSURL *url=[NSURL URLWithString:ref.toString];
            if([url.scheme isEqual:@"https"])[NSWorkspace.sharedWorkspace openURL:url];
        }
        return;
    }
    if([op isEqual:@"reviewed"]&&[m[@"at"]isKindOfClass:NSNumber.class]){
        sendPacket(@{@"type":op,@"at":m[@"at"]});return;
    }
    if([op isEqual:@"brandMenu"]){[self brandMenu:nil];return;}
    if([op isEqual:@"language"]){[self applyLanguage:m];return;}
    if([op isEqual:@"ready"]){
        ready=YES;sentIcons=[NSMutableSet new];
        NSString *logo=pngURL(driveMark(),240);
        if(logo)evaluate(@"receiveIcons",@{@"_logo":logo});
        sendPacket(@{@"type":@"display"});
    }
    else if([op isEqual:@"icons"]&&[m[@"names"] isKindOfClass:NSArray.class])supplyIcons(m[@"names"]);
    else if([op isEqual:@"profile"]&&[m[@"id"] isKindOfClass:NSString.class]&&[m[@"date"] isKindOfClass:NSString.class]&&[m[@"tbw"] isKindOfClass:NSNumber.class]){
        NSDictionary *out=sendPacket(@{@"type":op,@"id":m[@"id"],@"date":m[@"date"],@"tbw":m[@"tbw"]});
        feedback=[out[@"skip"] boolValue]||saveFailed?UI(@"未能儲存，請確認裝置和輸入值。",@"Could not save. Check the drive and the values you entered."):UI(@"已儲存這顆 SSD 的資料",@"Drive settings saved");render();
    }
    else if([op isEqual:@"snapshot"]||[op isEqual:@"eventSnapshot"]){
        NSDictionary *r=[[js[@"monitorEvent"] callWithArguments:@[@{@"type":op,@"at":m[@"at"]?:@0}]] toDictionary];
        if(r)evaluate(@"openSnapshot",r);
    }
    else if([op isEqual:@"query"])sendPacket(@{@"type":op,@"mode":m[@"mode"]?:@"live",@"scale":m[@"scale"]?:@"hour",@"at":m[@"at"]?:NSNull.null,@"custom":m[@"custom"]?:NSNull.null,@"requestId":m[@"requestId"]?:@0});
    else if([op isEqual:@"refresh"]){sample(YES);if(!running)render();}
    else if([op isEqual:@"sync"]){if(now()-lastImport>=30000)refreshPower();else{feedback=UI(@"剛更新過系統紀錄，請稍後再試。",@"History was just updated. Try again shortly.");render();}}
    else if([op isEqual:@"toggle"])[self toggle:nil];
    else if([op isEqual:@"config"]&&[m[@"cfg"] isKindOfClass:NSDictionary.class]){
        BOOL prior=[prefs[@"imports"] boolValue];
        BOOL request=[m[@"cfg"][@"notify"] boolValue]&&(![prefs[@"notify"] boolValue]||notificationDenied);
        sendPacket(@{@"type":op,@"cfg":m[@"cfg"]});
        if(prior!=[prefs[@"imports"] boolValue]){importGeneration++;if(!prior)refreshPower();}
        if(request){
#ifndef QA
            [UNUserNotificationCenter.currentNotificationCenter requestAuthorizationWithOptions:UNAuthorizationOptionAlert completionHandler:^(BOOL granted,NSError *error){
                dispatch_async(dispatch_get_main_queue(),^{notificationDenied=!granted;render();});
            }];
#endif
        }
        feedback=saveFailed?UI(@"無法儲存設定，請檢查本機剩餘空間。",@"Could not save settings. Check free space on your Mac."):UI(@"設定已儲存",@"Settings saved");render();
    }else if([op isEqual:@"login"]){
#ifndef QA
        SMAppService *svc=SMAppService.mainAppService;
        if(svc.status==SMAppServiceStatusRequiresApproval)[SMAppService openSystemSettingsLoginItems];
        else{
            NSError *e=nil;BOOL ok=svc.status==SMAppServiceStatusEnabled?[svc unregisterAndReturnError:&e]:[svc registerAndReturnError:&e];
            if(!ok)message(UI(@"無法變更登入項目",@"Cannot change login items"),UI(@"請把 App 放進「應用程式」資料夾，再到「系統設定」檢查登入項目。",@"Move the app to Applications and check Login Items in System Settings."));
        }
#endif
        render();
    }else if([op isEqual:@"folder"]){
        NSOpenPanel *panel=NSOpenPanel.openPanel;panel.canChooseDirectories=YES;panel.canChooseFiles=NO;panel.canCreateDirectories=NO;
        panel.prompt=UI(@"監看",@"Watch");panel.message=UI(@"選擇內建磁碟上的資料夾",@"Choose a folder on the internal drive");
        [panel beginSheetModalForWindow:window completionHandler:^(NSModalResponse response){
            if(response!=NSModalResponseOK)return;
            NSString *path=panel.URL.path.stringByResolvingSymlinksInPath;
            if(localFolder(path)&&![path isEqual:@"/"]&&![path isEqual:@"/System/Volumes/Data"])sendPacket(@{@"type":@"folder",@"path":path});
            else message(UI(@"無法監看這個位置",@"Cannot watch this location"),UI(@"請選內建磁碟上的單一資料夾。",@"Choose a single folder on the internal drive."));
        }];
    }else if([op isEqual:@"unwatch"])sendPacket(@{@"type":@"folder",@"path":@""});
    else if([op isEqual:@"clear"]){
        NSAlert *a=[NSAlert new];a.icon=driveMark();a.messageText=UI(@"清除所有監測紀錄？",@"Clear all history?");
        a.informativeText=UI(@"將清除寫入量、程序排行、警報與大檔紀錄，並關閉「匯入 macOS 系統紀錄」。受監看的檔案和 macOS 的原始紀錄都會保留。",@"This removes write totals, process rankings, alerts and large file records. It also turns off “Import macOS history”. Your files and macOS records are preserved.");
        [a addButtonWithTitle:UI(@"取消",@"Cancel")];[a addButtonWithTitle:UI(@"清除紀錄",@"Clear history")].hasDestructiveAction=YES;
        [a beginSheetModalForWindow:window completionHandler:^(NSModalResponse response){
            if(response==NSAlertSecondButtonReturn){importGeneration++;sendPacket(@{@"type":@"clear"});restart();sample(YES);}
        }];
    }
}
-(void)applicationDidBecomeActive:(NSNotification*)n {if(ready)render();}
-(void)applicationDidFinishLaunching:(NSNotification*)n {
    worker=dispatch_queue_create("ssd.local.readings",DISPATCH_QUEUE_SERIAL);
    NSString *root=[NSHomeDirectory() stringByAppendingPathComponent:@"Library/Application Support"];
    NSString *dir=[root stringByAppendingPathComponent:ProductName];
    NSString *legacy=[root stringByAppendingPathComponent:@"SSD Monitor"];
    if(![NSFileManager.defaultManager fileExistsAtPath:[dir stringByAppendingPathComponent:@"monitor.sqlite"]]&&localFolder(legacy)&&
       ([NSFileManager.defaultManager fileExistsAtPath:[legacy stringByAppendingPathComponent:@"monitor.sqlite"]]||
        [NSFileManager.defaultManager fileExistsAtPath:[legacy stringByAppendingPathComponent:@"history.json"]]))dir=legacy;
    chooseLanguage([NSUserDefaults.standardUserDefaults stringForKey:@"Language"]);
#ifdef QA
    chooseLanguage([NSProcessInfo.processInfo.arguments containsObject:@"--english"]?@"en":@"zh-Hant");
    dir=[NSFileManager.defaultManager.currentDirectoryPath stringByAppendingPathComponent:@"TestRecords"];
#endif
    NSDictionary *store=localFolder(dir.stringByDeletingLastPathComponent)&&(![NSFileManager.defaultManager fileExistsAtPath:dir]||localFolder(dir))?loadStore(dir):nil;
    js=[JSContext new];
    [js evaluateScript:resource(@"endurance.js")];
    [js evaluateScript:resource(@"engine.js")];loadWriterNames();
#ifdef QA
    previewMode=[NSProcessInfo.processInfo.arguments containsObject:@"--preview"];
    NSDictionary *fixture=nil;
    if(previewMode){
        [js evaluateScript:resource(@"fixtures.js")];
        fixture=[[js[@"makePreview"]callWithArguments:@[]]toDictionary];
        if(!fixture[@"state"]||!fixture[@"t"])exit(93);
        store=fixture[@"state"];previewTime=[fixture[@"t"]longLongValue];
    }
#endif
    if(!store||!sendPacket(@{@"type":@"load",@"state":store})){
#ifdef QA
        exit(23);
#else
        message(UI(@"無法開啟監測紀錄",@"Cannot open history"),UI(@"請確認「Mac SSD Wear」沒有重複開啟。若仍然無法開啟，請先備份本機監測資料夾，再檢查檔案權限。",@"Check whether Mac SSD Wear is already running. If the issue persists, back up the app’s data folder and check its permissions."));
        [NSApp terminate:nil];return;
#endif
    }
#ifndef QA
    UNUserNotificationCenter.currentNotificationCenter.delegate=self;
#endif
    item=[NSStatusBar.systemStatusBar statusItemWithLength:NSSquareStatusItemLength];
    NSStatusBarButton *button=item.button;
    button.image=statusGlyph();button.imagePosition=NSImageOnly;button.title=@"";
    button.action=@selector(peek:);button.target=self;
    statusDot=[[SSDStatusDot alloc]initWithFrame:NSMakeRect(NSMidX(button.bounds)+2,NSMidY(button.bounds)+(button.isFlipped?1.5:-9.5),8,8)];
    // The button can be flipped by AppKit. Anchor the light to the glyph's
    // lower right in visual coordinates, independent of the superview origin.
    statusDot.autoresizingMask=NSViewMinXMargin|NSViewMaxXMargin|NSViewMinYMargin|NSViewMaxYMargin;
    [button addSubview:statusDot];
    [self installMenus];
    NSRect visible=NSScreen.mainScreen.visibleFrame;
    NSRect rect=NSMakeRect(0,0,MIN(1112,visible.size.width-24),MIN(736,visible.size.height-60));
    window=[[NSWindow alloc]initWithContentRect:rect styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable|NSWindowStyleMaskResizable backing:NSBackingStoreBuffered defer:NO];
    window.contentMinSize=NSMakeSize(820,540);window.title=ProductName;window.releasedWhenClosed=NO;window.delegate=self;
    [window center];
    NSNotificationCenter *nc=NSWorkspace.sharedWorkspace.notificationCenter;
    [nc addObserver:self selector:@selector(willSleep:) name:NSWorkspaceWillSleepNotification object:nil];
    [nc addObserver:self selector:@selector(didWake:) name:NSWorkspaceDidWakeNotification object:nil];
#ifdef QA
    if(previewMode){
        for(NSDictionary *packet in fixture[@"packets"])sendPacket(packet);
        liveMemory=fixture[@"mem"];
        lampRead(&lamp,previewTime-60000,@100,16384);
        for(int i=1;i<=60;i++)lampRead(&lamp,previewTime-60000+1000*i,@(i<5?100:2178),16384);
        [self show:nil];runQA(self);return;
    }
#endif
    restart();[self show:nil];sample(YES);refreshPower();
    reschedule();
#ifdef QA
    runQA(self);
#endif
}
@end
int main(void){
    @autoreleasepool{
        umask(0077);
        NSApplication *app=NSApplication.sharedApplication;
        static Monitor *delegate;delegate=[Monitor new];app.delegate=delegate;[app run];
    }
    return 0;
}
