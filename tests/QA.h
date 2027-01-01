// Runs in a dedicated QA bundle with a separate Application Support directory.
static void after(double delay,void(^f)(void)){dispatch_after(dispatch_time(DISPATCH_TIME_NOW,delay*NSEC_PER_SEC),dispatch_get_main_queue(),f);}
static void check(NSString *script,void(^done)(void)){
    [web evaluateJavaScript:script completionHandler:^(id result,NSError *error){
        if(error||![result boolValue]){NSLog(@"失敗 %@ %@",script,error);exit(31);}
        done();
    }];
}
static void shot(NSString *name,void(^done)(void)){
    [web takeSnapshotWithConfiguration:nil completionHandler:^(NSImage *img,NSError *error){
        if(!img){NSLog(@"無法擷取 %@",error);exit(32);}
        NSBitmapImageRep *rep=[NSBitmapImageRep imageRepWithData:img.TIFFRepresentation];
        if(![[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}] writeToFile:[name stringByAppendingString:@".png"] atomically:NO])exit(33);
        done();
    }];
}
static void runSteps(NSArray *steps,int i,Monitor *app){
    if(i>=steps.count){
        [item.button performClick:nil];
        after(.45,^{
            if(!quickPanel.shown)exit(66);
            for(NSView *v in quickPanel.contentViewController.view.subviews){
                if([v isKindOfClass:NSButton.class]&&[(NSButton*)v action]==@selector(terminate:)){
                    NSLog(@"介面、取樣與背景測試通過");[(NSButton*)v performClick:nil];return;
                }
            }
            exit(67);
        });return;
    }
    id action=steps[i];
    void(^next)(void)=^{runSteps(steps,i+1,app);};
    if([action isKindOfClass:NSNumber.class])after([action doubleValue],next);
    else if([action hasPrefix:@"#"])shot([action substringFromIndex:1],next);
    else if([action isEqual:@"about"]||[action isEqual:@"version"]){
        BOOL version=[action isEqual:@"version"];
        NSMenu *menu=NSApp.mainMenu.itemArray.firstObject.submenu;
        NSMenuItem *entry=menu.itemArray[version?1:0];
        if(entry.action!=(version?@selector(versionInfo:):@selector(aboutApp:)))exit(75);
        [menu performActionForItemAtIndex:version?1:0];
        after(.35,^{
            if(!infoPanel.visible)exit(76);
            BOOL link=NO,name=NO,number=NO;
            for(NSView *v in infoPanel.contentView.subviews){
                if([v isKindOfClass:NSButton.class]&&[[(NSButton*)v toolTip]isEqual:webLocation(version).absoluteString])link=YES;
                if([v isKindOfClass:NSTextField.class]){
                    NSString *value=[(NSTextField*)v stringValue];
                    if([value containsString:@"Jason Chen"])name=YES;
                    if([value containsString:releaseNumber()])number=YES;
                }
            }
            if(!link||!number||(!version&&!name))exit(77);
            NSView *panel=infoPanel.contentView;
            NSBitmapImageRep *rep=[panel bitmapImageRepForCachingDisplayInRect:panel.bounds];
            [panel cacheDisplayInRect:panel.bounds toBitmapImageRep:rep];
            NSString *file=[NSString stringWithFormat:@"%@-%@.png",action,useEnglish?@"en":@"zh"];
            if(![[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}]writeToFile:file atomically:NO])exit(78);
            [infoPanel close];next();
        });
    }
    else if([action isEqual:@"status"]){
        if(item.button.title.length||!item.button.image.isTemplate||item.length!=NSSquareStatusItemLength)exit(60);
        NSRect b=item.button.bounds,r=statusDot.frame;
        CGFloat top=item.button.isFlipped?NSMidY(r):NSHeight(b)-NSMidY(r);
        if(NSMidX(r)<=NSMidX(b)||top<=NSMidY(b)||!NSContainsRect(b,r))exit(61);
        [item.button performClick:nil];after(.5,^{
            if(!quickPanel.shown||web)exit(62);
            SSDPeek *panel=(SSDPeek*)quickPanel.contentViewController.view;
            if(!panel.pauseButton)exit(63);
            [panel.pauseButton performClick:nil];
            if(running||lamp.color!=Unknown)exit(64);
            [panel.pauseButton performClick:nil];if(!running)exit(65);
            [quickPanel close];next();
        });
    }
    else if([action isEqual:@"gear"]){
        [item.button performClick:nil];after(.4,^{
            if(!quickPanel.shown)exit(68);
            for(NSView *v in quickPanel.contentViewController.view.subviews){
                if([v isKindOfClass:NSButton.class]&&[(NSButton*)v action]==@selector(showSettings:)){
                    [(NSButton*)v performClick:nil];after(1.5,next);return;
                }
            }
            exit(69);
        });
    }
    else if([action isEqual:@"panel"]){
        SSDPeek *panel=[[SSDPeek alloc]initWithTarget:app];panel.appearance=window.effectiveAppearance;
        [panel refresh];
        NSBitmapImageRep *rep=[[NSBitmapImageRep alloc]initWithBitmapDataPlanes:NULL pixelsWide:panel.bounds.size.width*2 pixelsHigh:panel.bounds.size.height*2 bitsPerSample:8 samplesPerPixel:4 hasAlpha:YES isPlanar:NO colorSpaceName:NSCalibratedRGBColorSpace bytesPerRow:0 bitsPerPixel:0];
        rep.size=panel.bounds.size;
        [panel cacheDisplayInRect:panel.bounds toBitmapImageRep:rep];
        if(![[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}]writeToFile:@"panel.png" atomically:NO])exit(94);
        next();
    }
    else if([action isEqual:@"wide"]){[window setContentSize:NSMakeSize(1400,840)];next();}
    else if([action isEqual:@"finish"]){[NSApp terminate:nil];}
    else if([action isEqual:@"small"]){[window setContentSize:NSMakeSize(820,540)];window.appearance=[NSAppearance appearanceNamed:NSAppearanceNameAqua];next();}
    else if([action isEqual:@"close"]){[window close];if(web||!running)exit(35);sample(NO);next();}
    else if([action isEqual:@"open"]){[app performSelector:@selector(show:) withObject:nil];next();}
    else if([action isEqual:@"dark"]){[window setContentSize:NSMakeSize(1112,736)];window.appearance=[NSAppearance appearanceNamed:NSAppearanceNameDarkAqua];next();}
    else check(action,next);
}
// proc_pid_rusage CPU fields are Mach ticks. Check the timebase conversion
// against getrusage, which exposes seconds and microseconds on both CPUs.
#import <sys/resource.h>
static double taskCPUms(void){
    struct rusage u={0};
    if(getrusage(RUSAGE_SELF,&u))exit(88);
    return (u.ru_utime.tv_sec+u.ru_stime.tv_sec)*1000.+(u.ru_utime.tv_usec+u.ru_stime.tv_usec)*.001;
}
static double cpuUse(struct rusage_info_v4 a,struct rusage_info_v4 b,double startCPU,long long ms){
    mach_timebase_info_data_t info={0};mach_timebase_info(&info);
    double raw=(double)(b.ri_user_time-a.ri_user_time)+(b.ri_system_time-a.ri_system_time);
    double converted=raw*info.numer/info.denom/1.e6,actual=taskCPUms()-startCPU;
    if(fabs(actual-converted)>MAX(5.,actual*.05)||ms<=0)exit(89);
    return actual*100./ms;
}
static void watchTest(Monitor *app){
    after(8,^{
        NSString *dir=[NSFileManager.defaultManager.currentDirectoryPath stringByAppendingPathComponent:@"TestFolder"];
        if(![NSFileManager.defaultManager createDirectoryAtPath:dir withIntermediateDirectories:NO attributes:nil error:NULL])exit(40);
        sendPacket(@{@"type":@"config",@"cfg":@{@"big":@0.000004,@"notify":@NO,@"background":@YES}});
        sendPacket(@{@"type":@"folder",@"path":dir});if(!stream)exit(41);
        NSString *path=[dir stringByAppendingPathComponent:@"sample.dat"];
        if(![[(NSMutableData*)[NSMutableData dataWithLength:8192] copy] writeToFile:path atomically:NO])exit(42);
        after(7,^{
            if(![model[@"big"][0][@"path"] isEqual:path])exit(43);
            sendPacket(@{@"type":@"folder",@"path":@""});
            [window close];if(web||!running)exit(44);
            [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
            after(7,^{
                struct rusage_info_v4 start={0};
                if(proc_pid_rusage(getpid(),RUSAGE_INFO_V4,(rusage_info_t*)&start))exit(45);
                double startCPU=taskCPUms();long long begin=now(),old=lastRead;
                long long mark=lamp.samples[MAX(0,lamp.n-1)].t;
                NSLog(@"已完成資料夾警報和關窗測試。背景量測開始。");
                after(305,^{
                    struct rusage_info_v4 end={0};
                    if(proc_pid_rusage(getpid(),RUSAGE_INFO_V4,(rusage_info_t*)&end))exit(46);
                    long long ms=now()-begin;
                    NSLog(@"背景 %.1f 秒，CPU %.3f%%，記憶體 %.1f MB，寫入 %llu B，取樣時間前進 %lld 秒，燈號時間前進 %lld 秒，視窗已釋放 %d",ms/1000.,cpuUse(start,end,startCPU,ms),end.ri_phys_footprint/1e6,end.ri_diskio_byteswritten-start.ri_diskio_byteswritten,(lastRead-old)/1000,(lamp.samples[MAX(0,lamp.n-1)].t-mark)/1000,web==nil);
                    if(now()-lastRead>46000||lamp.n<2||web)exit(47);
                    [NSApp terminate:nil];
                });
            });
        });
    });
}

static void costWindow(NSString *label,int seconds,void(^done)(void)){
    struct rusage_info_v4 start={0};
    if(proc_pid_rusage(getpid(),RUSAGE_INFO_V4,(rusage_info_t*)&start))exit(80);
    double startCPU=taskCPUms();long long t=now();
    int mem=qaMemoryCount,drive=qaFullCount,saves=qaSaveCount;
    after(seconds,^{
        struct rusage_info_v4 end={0};
        if(proc_pid_rusage(getpid(),RUSAGE_INFO_V4,(rusage_info_t*)&end))exit(81);
        long long elapsed=now()-t;
        double cpu=cpuUse(start,end,startCPU,elapsed);
        NSLog(@"%@ %.1fs, CPU %.4f%%, %.1f MB, +%llu B, RAM %d, Disk %d, Saves %d",
            label,elapsed/1000.,cpu,end.ri_phys_footprint/1.e6,end.ri_diskio_byteswritten-start.ri_diskio_byteswritten,
            qaMemoryCount-mem,qaFullCount-drive,qaSaveCount-saves);
        if(!running||saveFailed||qaMemoryCount==mem||qaFullCount==drive)exit(82);
        done();
    });
}
static void profileTest(Monitor *app){
    after(12,^{
        if(!mainVisible()||currentPlan().disk!=5)exit(83);
        costWindow(@"主視窗",60,^{
            [window close];
            if(web||currentPlan().disk!=30)exit(84);
            [item.button performClick:nil];
            quickPanel.behavior=NSPopoverBehaviorApplicationDefined;
            after(1,^{
                if(!quickPanel.shown||currentPlan().disk!=3)exit(85);
                costWindow(@"快速面板",12,^{
                    [quickPanel close];
                    after(3,^{
                        if(currentPlan().disk!=30||pulse.timeInterval!=2)exit(86);
                        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
                        costWindow(@"背景",305,^{
                            if(web||now()-lastRead>45000)exit(87);
                            if([NSProcessInfo.processInfo.arguments containsObject:@"--long-check"]){
                                costWindow(@"背景含定期儲存",1560,^{[NSApp terminate:nil];});
                            }else [NSApp terminate:nil];
                        });
                    });
                });
            });
        });
    });
}

static void runQA(Monitor *app){
    if([NSProcessInfo.processInfo.arguments containsObject:@"--resource-test"]){profileTest(app);return;}
    if([NSProcessInfo.processInfo.arguments containsObject:@"--background-test"]){watchTest(app);return;}

    after(95,^{NSLog(@"測試逾時");exit(34);});
    NSString *layout=@"$('main').scrollWidth<=$('main').clientWidth+1&&document.documentElement.scrollWidth<=innerWidth";
    if(previewMode){
        NSArray *pages=@[@"dark",@1.4,layout,@"overviewMode='live';writerMode='now';home();true",@.35,@"#home",@"panel",
          @"$('recentPlot').querySelectorAll('button')[33].dispatchEvent(new MouseEvent('mouseenter'));!$('pointInfo').hidden",@.3,@"#hover",
          @"hidePoint();go('live');true",@.45,layout,@"#writers",
          @"(()=>{const all=document.querySelectorAll('#historyPlot .probe:not(.missing)');for(const b of all){b.dispatchEvent(new MouseEvent('mouseenter'));const tip=$('pointInfo').getBoundingClientRect(),dot=b.querySelector('i').getBoundingClientRect();if($('pointInfo').hidden||tip.left<0||tip.top<0||tip.right>innerWidth||tip.bottom>innerHeight||Math.min(Math.abs(tip.left-dot.right),Math.abs(tip.right-dot.left))>18)return false}hidePoint();return true})()",
          @"$('periods').querySelector('[data-value=seven]').click();true",@.4,@"#week",
          @"go('power');true",@.45,layout,@"#history",
          @"go('memory');true",@.35,layout,@"#memory",
          @"data.lamp.points.length===60&&data.lamp.points.reduce((a,x)=>a+x[2],0)===data.lamp.bytes&&data.lamp.added===0&&data.lamp.level===1&&data.mem.allocated>data.mem.used",
          @"go('health');true",@.35,layout,@"#health",
          @"(()=>{const b=document.querySelector('.tbwValue'),o=document.querySelector('.tbwOrigin');return b.textContent.includes('1,600 TB')&&o.textContent===(english?'Unofficial estimate':'非官方估算')&&b.getBoundingClientRect().bottom<innerHeight&&o.getBoundingClientRect().bottom<innerHeight&&!b.closest('details')&&!document.querySelector('.healthMethod').open})()",
          @"document.querySelector('.healthMethod').open=true;document.querySelector('.healthMethod').scrollIntoView({block:'start'});true",@.35,@"#method",
          @"go('alerts');true",@.35,layout,@"#alerts",
          @"$('logMode').children[1].click();true",@.3,layout,@"#files",
          @"go('settings');document.querySelector('.cadence').open=true;true",@.4,layout,@"#settings",
          @"$('main').scrollTop=$('main').scrollHeight;true",@.2,layout,@"#limits",
          @"small",@.4,@"go('health');true",@.3,layout,
          @"(()=>{const r=document.querySelector('.tbwValue').getBoundingClientRect();return r.top>0&&r.bottom<innerHeight&&document.querySelector('.tbwOrigin').getBoundingClientRect().right<innerWidth})()",@"#smallHealth",
          @"go('home');true",@.4,layout,@"#small",
          @"go('memory');true",@.35,layout,@"#smallMem",
          @"go('live');true",@.4,layout,@"#smallWriters",
          @"go('alerts');logMode='events';alerts();true",@.35,layout,@"#smallAlerts",
          @"go('live',null,null,null,null,'hour');true",@.4,@"!pending&&chosen.scale==='hour'&&chosen.mode==='live'",
          @"(()=>{const n=chosen.known;window.sampleTotal=n;return $('subtotal').textContent.includes(size(n))&&$('rankTime').textContent===rangeTitle(chosen)})()",
          @"$('periods').querySelector('[data-value=seven]').click();true",@.28,@"chosen.known>sampleTotal&&$('subtotal').textContent.includes(size(chosen.known))&&$('detail').textContent.includes(rangeTitle(chosen))",
          @"$('filters').children[1].click();filter==='AI'&&$('ranking').textContent.includes('Ollama')&&!$('ranking').textContent.includes('Safari')",
          @"$('filters').firstChild.click();$('historyPlot').querySelector('button:last-of-type').click();true",@.25,@"chosen.at!=null&&$('detail').textContent.includes(rangeTitle(chosen))&&$('rankTime').textContent===rangeTitle(chosen)",
          @"$('deselect').click();true",@.35,@"chosen.at===null",
          @"wide",@.4,@"go('live');true",@.4,layout,@"#wide",
          @"(()=>{let clicked={...data.last,b:112233,apps:[['Example',240]],detail:[]};render({...data,writer:'Example',writerSample:clicked});return chosen.b===112233&&chosen.known===240&&selection==='Example'&&page==='live'})()",
          @"about",@"version",
          @"finish"];
        runSteps(pages,0,app);return;
    }
    NSArray *steps=@[@"dark",@16.5,@"data&&data.today.ms>0&&data.drives.length>0&&data.lamp.level>0",layout,@"#home",
        @"(()=>{const s=document.querySelector('#stats button'),r=document.querySelector('#gauges .dial'),open=document.querySelector('#recentPlot button:not(:disabled)');if(open)open.focus({preventScroll:true});render({...data});return s===document.querySelector('#stats button')&&r===document.querySelector('#gauges .dial')&&(!open||document.activeElement===open)})()",
        @"$('stats').querySelectorAll('button').length===4&&$('stats').textContent.includes(english?'Last hour':'近 1 小時')&&$('gauges').textContent.includes('RAM')&&document.querySelector('.brandIcon').naturalWidth>0",@"data.hist.apps.length===0||data.hist.total>0&&!!$('writers').querySelector('.dial')",
        @"$('overviewMode').firstChild.click();true",@0.2,
        @"(()=>{const b=$('recentPlot').querySelector('button:last-of-type');b.dispatchEvent(new MouseEvent('mouseenter'));const tip=$('pointInfo'),r=tip.getBoundingClientRect(),v=b.querySelector('i').getBoundingClientRect();return !tip.hidden&&tip.innerText.includes('/s')&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&Math.min(Math.abs(r.left-v.right),Math.abs(r.right-v.left))<18})()",@0.15,@"#hover",
        @"hidePoint();true",@"$('recentPlot').querySelector('button:last-of-type').click();true",@0.5,
        @"!!focusSample&&chosen.b===focusSample.b&&page==='live'",@"go('home');true",
        @"$('toHistory').click();true",@1,@"page==='power'&&!!chosen&&chosen.bars.length===7",layout,@"#power",
        @"$('filters').children[1].click();filter==='AI'",@"$('find').value='___nomatch___';$('find').oninput();$('ranking').children.length===1",
        @"$('find').value='';$('filters').firstChild.click();true",
        @"$('periods').querySelector('button:last-of-type').click();true",@0.6,@"chosen.scale==='month'&&chosen.bars.length===7",layout,
        @"$('historyPlot').querySelector('button:last-of-type').click();true",@0.6,@"chosen.at!==null",
        @"$('onDate').value=iso(data.t);$('onDate').onchange();true",@0.6,@"chosen.scale==='date'&&chosen.bars.length>=23",
        @"go('memory');true",@0.5,layout,@"#memory",
        @"$('memSummary').textContent.includes(english?'Swap':'交換檔')&&document.querySelector('#memSummary .dual')!==null",
        @"$('swapMode').querySelector('[data-value=seven]').click();$('swapPlot').querySelectorAll('button').length===7",
        @"$('redLimit').click();page==='settings'&&document.activeElement===form.elements.red",
        @"go('home');$('overviewMode').querySelector('[data-value=seven]').click();$('recentPlot').querySelectorAll('button').length===7",
        @"go('power');go('live');go('power');true",@0.7,@"page==='power'&&chosen.mode==='power'",
        @"$('periods').children[4].click();$('periods').children[2].click();$('periods').children[1].click();true",@0.8,@"chosen.scale==='seven'&&$('periods').children[1].getAttribute('aria-pressed')==='true'",
        @"$('find').value='QATest';$('find').oninput();go('home');go('power');true",@0.6,@"$('find').value==='QATest'&&chosen.scale==='seven'",
        @"$('find').value='';$('find').oninput();true",@"go('live');true",@0.6,@"chosen.mode==='live'&&[24,25].includes(chosen.bars.length)",layout,@"#live",
        @"$('periods').querySelector('[data-value=one]').click();true",@0.6,@"chosen.scale==='one'&&$('rankTime').textContent===rangeTitle(chosen)&&Math.abs(chosen.to-chosen.from-3600000)<5",layout,
        @"$('periods').querySelector('[data-value=hour]').click();true",@0.5,@"chosen.scale==='hour'&&$('rankTime').textContent===rangeTitle(chosen)",
        @"small",@0.6,layout,@"go('home');true",@0.4,layout,@"#small",
        @"go('power');true",@0.6,layout,@"#smallPower",@"go('health');true",@0.4,layout,@"#health",@"go('alerts');true",@0.3,layout,@"#alerts",@"$('logMode').lastElementChild.previousElementSibling.click();!$('largeFiles').hidden",@"$('logMode').firstChild.click();!$('events').hidden",@"go('settings');true",@0.4,layout,@"#settings",
        @"(()=>{for(const el of form.querySelectorAll('input[type=number]')){const initial=el.value;for(const bad of ['','-1','10000000000']){el.value=bad;if(el.validity.valid)return false}el.value=initial;if(!el.validity.valid)return false}return true})()",
        @"about",@"version",
        @"form.elements.hour.value=17;form.elements.hour.dispatchEvent(new Event('input',{bubbles:true}));$('language').value=english?'zh-Hant':'en';$('language').onchange();true",@1.4,
        @"page==='settings'&&form.elements.hour.value==='17'&&data.cfg.hour!==17&&document.documentElement.lang.startsWith(english?'en':'zh')&&$('language').value===(english?'en':'zh-Hant')",
        @"about",@"version",
        @"$('language').value=english?'zh-Hant':'en';$('language').onchange();true",@1.4,
        @"page==='settings'&&form.elements.hour.value==='17'&&$('language').value===(english?'en':'zh-Hant')",
        @"form.elements.hints.click();true",@0.5,@"data.cfg.hints===form.elements.hints.checked",
        @"form.elements.red.value=321;form.elements.red.dispatchEvent(new Event('input',{bubbles:true}));form.requestSubmit();true",@0.6,@"data.cfg.red===321&&!data.saveFailed",
        @"$('toggle').click();true",@0.5,@"!data.enabled&&data.lamp.level===0",
        @"$('toggle').click();true",@0.6,@"data.enabled",@"close",@2,@"status",@0.04,@"status",@0.12,@"status",@0.5,@"gear",@"page==='settings'&&data.enabled&&data.latest>0",layout,@"go('home');true",@0.4,@"$('writers').children.length>0",layout];
    runSteps(steps,0,app);
}
