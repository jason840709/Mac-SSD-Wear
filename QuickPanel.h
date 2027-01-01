// Native menu-bar artwork and popover. A hidden main window requires no WebKit process.
static NSColor *lampColor(int n){
    return @[NSColor.systemGrayColor,NSColor.systemGreenColor,NSColor.systemOrangeColor,NSColor.systemRedColor][MAX(0,MIN(n,3))];
}
static NSImage *statusGlyph(void){
    NSImage *icon=[NSImage imageWithSize:NSMakeSize(19,18) flipped:YES drawingHandler:^BOOL(NSRect r){
        [NSColor.blackColor setStroke];
        NSBezierPath *p=[NSBezierPath bezierPath];
        [p moveToPoint:NSMakePoint(14.8,15.5)];
        [p lineToPoint:NSMakePoint(3.5,15.5)];
        [p curveToPoint:NSMakePoint(1.1,12.6) controlPoint1:NSMakePoint(1.5,15.5) controlPoint2:NSMakePoint(.8,14.3)];
        [p lineToPoint:NSMakePoint(2.8,3.6)];
        [p curveToPoint:NSMakePoint(5.1,1.8) controlPoint1:NSMakePoint(3,2.4) controlPoint2:NSMakePoint(3.7,1.8)];
        [p lineToPoint:NSMakePoint(13.1,1.8)];
        [p curveToPoint:NSMakePoint(15.5,3.7) controlPoint1:NSMakePoint(14.6,1.8) controlPoint2:NSMakePoint(15.2,2.3)];
        [p lineToPoint:NSMakePoint(17.3,12.6)];
        [p curveToPoint:NSMakePoint(14.8,15.5) controlPoint1:NSMakePoint(17.6,14.2) controlPoint2:NSMakePoint(16.8,15.5)];
        [p closePath];
        [p moveToPoint:NSMakePoint(1.7,12.5)];[p lineToPoint:NSMakePoint(17,12.5)];
        [p moveToPoint:NSMakePoint(4.3,8.2)];
        for(NSValue *v in @[[NSValue valueWithPoint:NSMakePoint(6.5,8.2)],[NSValue valueWithPoint:NSMakePoint(8.1,4.9)],[NSValue valueWithPoint:NSMakePoint(10.2,10.1)],[NSValue valueWithPoint:NSMakePoint(11.7,7.2)],[NSValue valueWithPoint:NSMakePoint(13.6,7.2)]])[p lineToPoint:v.pointValue];
        p.lineCapStyle=NSLineCapStyleRound;p.lineJoinStyle=NSLineJoinStyleRound;p.lineWidth=1.45;[p stroke];
        CGContextRef c=NSGraphicsContext.currentContext.CGContext;
        CGContextSaveGState(c);CGContextSetBlendMode(c,kCGBlendModeClear);
        CGContextFillEllipseInRect(c,CGRectMake(10.8,9.8,9.4,9.4));CGContextRestoreGState(c);
        return YES;
    }];
    icon.template=YES;return icon;
}
@interface SSDStatusDot:NSView
@property NSInteger level;
@property BOOL unread;
@end
@implementation SSDStatusDot
-(NSView*)hitTest:(NSPoint)pt{return nil;}
-(void)drawRect:(NSRect)rect{
    NSBezierPath *circle=[NSBezierPath bezierPathWithOvalInRect:NSInsetRect(self.bounds,.5,.5)];
    [lampColor((int)self.level) setFill];[circle fill];
    [[NSColor.blackColor colorWithAlphaComponent:.23] setStroke];circle.lineWidth=.55;[circle stroke];
    if(self.unread){
        [[NSColor.whiteColor colorWithAlphaComponent:.96]setFill];
        [[NSBezierPath bezierPathWithOvalInRect:NSInsetRect(self.bounds,2.7,2.7)]fill];
    }
}
@end
static SSDStatusDot *statusDot;
static NSPopover *quickPanel;
static NSString *pendingSource;

static NSString *pngURL(NSImage *img,NSInteger side){
    if(!img)return nil;
    NSBitmapImageRep *rep=[[NSBitmapImageRep alloc]initWithBitmapDataPlanes:NULL pixelsWide:side pixelsHigh:side bitsPerSample:8 samplesPerPixel:4 hasAlpha:YES isPlanar:NO colorSpaceName:NSCalibratedRGBColorSpace bytesPerRow:0 bitsPerPixel:0];
    [NSGraphicsContext saveGraphicsState];NSGraphicsContext.currentContext=[NSGraphicsContext graphicsContextWithBitmapImageRep:rep];
    [img drawInRect:NSMakeRect(0,0,side,side) fromRect:NSZeroRect operation:NSCompositingOperationCopy fraction:1];
    [NSGraphicsContext restoreGraphicsState];
    NSData *png=[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
    return png?[NSString stringWithFormat:@"data:image/png;base64,%@",[png base64EncodedStringWithOptions:0]]:nil;
}
static NSDictionary *runningIcons(void){
    static NSDictionary *icons;static long long updated;
    if(icons&&now()-updated<30000&&now()>=updated)return icons;
    NSMutableDictionary *map=[NSMutableDictionary new];
    for(NSRunningApplication *app in NSWorkspace.sharedWorkspace.runningApplications){
        if(app.activationPolicy!=NSApplicationActivationPolicyRegular)continue;
        NSString *url=app.bundleURL.path;
        if(![url hasPrefix:@"/Applications/"]&&![url hasPrefix:@"/System/Applications/"])continue;
        NSString *name=url.lastPathComponent.stringByDeletingPathExtension;
        if(!name.length)continue;
        map[name.lowercaseString]=app;
        if(app.localizedName.length)map[app.localizedName.lowercaseString]=app;
        if(app.bundleIdentifier.length)map[app.bundleIdentifier.lowercaseString]=app;
    }
    icons=map;updated=now();return icons;
}
static NSImage *processImage(NSString *key){
    if([key isEqual:ProductName]||[key isEqual:NSBundle.mainBundle.bundleIdentifier])return driveMark();
    NSRunningApplication *a=runningIcons()[key.lowercaseString];return a.icon;
}
static NSString *humanBytes(double value){
    if(!isfinite(value)||value<0)return @"—";
    if(value>=1e12)return [NSString stringWithFormat:@"%.2f TB",value/1e12];
    if(value>=1e9)return [NSString stringWithFormat:@"%.2f GB",value/1e9];
    if(value>=1e6)return [NSString stringWithFormat:@"%.1f MB",value/1e6];
    if(value>=1e3)return [NSString stringWithFormat:@"%.1f KB",value/1e3];
    return [NSString stringWithFormat:@"%.0f B",value];
}
// macOS labels binary memory capacities in GB. Drive writes use decimal GB.
static NSString *ramAmount(double bytes){
    if(bytes<0||!isfinite(bytes))return @"—";
    if(bytes>=1073741824.)return [NSString stringWithFormat:@"%.2f GB",bytes/1073741824.];
    if(bytes>=1048576.)return [NSString stringWithFormat:@"%.1f MB",bytes/1048576.];
    return bytes>0?[NSString stringWithFormat:@"%.0f KB",bytes/1024.]:@"0 MB";
}
static NSString *capacityText(double n,double total,BOOL ram){
    if(!(total>0)||n<0||n>total)return @"—";
    double unit=ram?1073741824.:1e9;
    if(!ram&&total>=1e12)return [NSString stringWithFormat:@"%.2f / %.2f TB",n/1e12,total/1e12];
    if(ram&&n>0&&n<unit*.05)return [NSString stringWithFormat:@"%@ / %.0f GB",ramAmount(n),total/unit];
    if(fabs(round(total/unit)-total/unit)<.01)return [NSString stringWithFormat:@"%.1f / %.0f GB",n/unit,total/unit];
    return [NSString stringWithFormat:@"%.1f / %.1f GB",n/unit,total/unit];
}
static void caption(NSString *s,NSRect r,CGFloat size,NSFontWeight w,NSColor *color,NSTextAlignment align){
    NSMutableParagraphStyle *ps=[NSMutableParagraphStyle new];ps.alignment=align;ps.lineBreakMode=NSLineBreakByTruncatingTail;
    [s drawInRect:r withAttributes:@{NSFontAttributeName:[NSFont monospacedDigitSystemFontOfSize:size weight:w],NSForegroundColorAttributeName:color,NSParagraphStyleAttributeName:ps}];
}
static void arcRing(CGPoint center,double ratio,NSColor *color,CGFloat radius,CGFloat width){
    CGContextRef c=NSGraphicsContext.currentContext.CGContext;
    CGContextSaveGState(c);CGContextSetLineWidth(c,width);CGContextSetLineCap(c,kCGLineCapRound);
    CGContextSetStrokeColorWithColor(c,NSColor.quaternaryLabelColor.CGColor);
    CGContextStrokeEllipseInRect(c,CGRectMake(center.x-radius,center.y-radius,2*radius,2*radius));
    if(isfinite(ratio)&&ratio>0){
        CGContextSetStrokeColorWithColor(c,color.CGColor);
        CGContextAddArc(c,center.x,center.y,radius,-M_PI_2,-M_PI_2+MIN(1,ratio)*2*M_PI,0);CGContextStrokePath(c);
    }
    CGContextRestoreGState(c);
}
static void ring(CGPoint center,double ratio,NSString *title,NSString *value,NSColor *color,double inner){
    arcRing(center,ratio,color,29,5);
    if(inner>=0)arcRing(center,inner,NSColor.systemPurpleColor,22,3.5);
    NSString *percent=ratio>=0&&isfinite(ratio)?[NSString stringWithFormat:@"%.0f%%",round(100*ratio)]:@"—";
    caption(percent,NSMakeRect(center.x-27,center.y-9,54,20),13,NSFontWeightSemibold,NSColor.labelColor,NSTextAlignmentCenter);
    caption(title,NSMakeRect(center.x-58,center.y+36,116,18),12,NSFontWeightSemibold,NSColor.labelColor,NSTextAlignmentCenter);
    caption(value,NSMakeRect(center.x-60,center.y+54,120,18),11.5,NSFontWeightRegular,NSColor.secondaryLabelColor,NSTextAlignmentCenter);
}
static NSString *pressureLabel(NSDictionary *m){
    switch([m[@"pressure"]intValue]){
        case 1:return UI(@"記憶體壓力正常",@"Pressure normal");
        case 2:return UI(@"記憶體壓力偏高",@"Pressure elevated");
        case 4:return UI(@"記憶體壓力過高",@"Pressure high");
        default:return UI(@"記憶體壓力 —",@"Pressure —");
    }
}
static NSString *panelClock(NSNumber *stamp){
    static NSDateFormatter *f;
    if(!f){f=[NSDateFormatter new];f.locale=[NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];f.dateFormat=@"HH:mm:ss";}
    return [f stringFromDate:[NSDate dateWithTimeIntervalSince1970:stamp.doubleValue/1000.]];
}
static void drawSmallIcon(NSImage *image,NSRect rect){
    [image drawInRect:rect fromRect:NSZeroRect operation:NSCompositingOperationSourceOver fraction:1 respectFlipped:YES hints:nil];
}
static void lineAt(CGFloat y){[[NSColor.labelColor colorWithAlphaComponent:.15] setFill];NSRectFill(NSMakeRect(16,y,336,0.5));}
// Render against the button's current appearance even when the popover
// changes appearance independently from the menu bar.
@interface SSDPanelButton:NSButton
@property(copy) NSString *glyph;
@end
@implementation SSDPanelButton
-(void)viewDidChangeEffectiveAppearance{[super viewDidChangeEffectiveAppearance];self.needsDisplay=YES;}
-(void)drawRect:(NSRect)dirty{
    CGFloat x=NSMidX(self.bounds),y=NSMidY(self.bounds);
    if(self.highlighted){[[NSColor.labelColor colorWithAlphaComponent:.1]setFill];
        [[NSBezierPath bezierPathWithRoundedRect:NSInsetRect(self.bounds,2,1) xRadius:6 yRadius:6]fill];}
    NSColor *ink=[NSColor.labelColor colorWithAlphaComponent:.82];[ink setFill];[ink setStroke];
    NSBezierPath *p=[NSBezierPath new];p.lineWidth=1.65;p.lineJoinStyle=NSLineJoinStyleRound;p.lineCapStyle=NSLineCapStyleRound;
    if([self.glyph isEqual:@"pause.fill"]){
        for(int i=-1;i<=1;i+=2)[[NSBezierPath bezierPathWithRoundedRect:NSMakeRect(x+3.5*i-2,y-6.5,4,13) xRadius:1 yRadius:1]fill];
    }else if([self.glyph isEqual:@"play.fill"]){
        [p moveToPoint:NSMakePoint(x-4.5,y-7)];[p lineToPoint:NSMakePoint(x+6.5,y)];[p lineToPoint:NSMakePoint(x-4.5,y+7)];[p closePath];[p fill];
    }else if([self.glyph isEqual:@"gearshape"]){
        [p appendBezierPathWithOvalInRect:NSMakeRect(x-2.4,y-2.4,4.8,4.8)];
        for(int i=0;i<32;i++){
            double a=(i-.5)*M_PI/16,r=i%4<2?8.2:6.5;
            NSPoint q=NSMakePoint(x+r*cos(a),y+r*sin(a));if(i)[p lineToPoint:q];else [p moveToPoint:q];
        }
        [p closePath];[p stroke];
    }else{
        double direction=self.isFlipped?-1:1;
        for(int i=0;i<=50;i++){
            double angle=(.72+4.84*i/50);
            NSPoint q=NSMakePoint(x+7*sin(angle),y+direction*7*cos(angle));
            if(i)[p lineToPoint:q];else [p moveToPoint:q];
        }
        [p moveToPoint:NSMakePoint(x,y+direction*8)];[p lineToPoint:NSMakePoint(x,y)];[p stroke];
    }
}
@end
@interface SSDPeek:NSView
@property(nonatomic,strong) NSButton *pauseButton;
@property(nonatomic,strong) NSArray<NSButton*> *writers;
@property(nonatomic,strong) NSSegmentedControl *period;
@property(nonatomic,strong) NSButton *eventButton;
@property(nonatomic,strong) NSDictionary *shownData;
@property(nonatomic,strong) NSNumber *offered;
@property(nonatomic) BOOL eventMode;
-(void)refresh;
-(void)prepare;
@end
@implementation SSDPeek
-(BOOL)isFlipped{return YES;}
-(NSButton*)control:(NSRect)frame name:(NSString*)name symbol:(NSString*)symbol action:(SEL)action target:(id)target{
    NSButton *b=symbol?[[SSDPanelButton alloc]initWithFrame:frame]:[NSButton buttonWithTitle:@"" target:target action:action];
    b.frame=frame;b.title=@"";b.bordered=NO;b.target=target;b.action=action;
    b.toolTip=name;[b setAccessibilityLabel:name];
    if(symbol){
        ((SSDPanelButton*)b).glyph=symbol;
    }else [b setTransparent:YES];
    [self addSubview:b];return b;
}
-(instancetype)initWithTarget:(id)t{
    if((self=[super initWithFrame:NSMakeRect(0,0,368,556)])){
        [self control:NSMakeRect(10,8,348,56) name:UI(@"開啟總覽",@"Open overview") symbol:nil action:@selector(openOverview:) target:t];
        [self control:NSMakeRect(5,72,119,112) name:UI(@"查看磁碟空間",@"Show disk usage") symbol:nil action:@selector(openDrive:) target:t];
        [self control:NSMakeRect(125,72,118,112) name:UI(@"查看記憶體",@"Show memory") symbol:nil action:@selector(showMemory:) target:t];
        [self control:NSMakeRect(244,72,119,112) name:UI(@"查看 SSD 耗損",@"Show SSD wear") symbol:nil action:@selector(openDrive:) target:t];
        [self control:NSMakeRect(10,183,348,32) name:UI(@"紫色內圈顯示交換檔使用比例，macOS 會依需要調整容量。",@"The inner ring shows swap use. macOS adjusts the allocation as needed.") symbol:nil action:@selector(showMemory:) target:t];
        self.period=[NSSegmentedControl segmentedControlWithLabels:@[UI(@"近期活動",@"Recent activity"),UI(@"最近事件",@"Last event")] trackingMode:NSSegmentSwitchTrackingSelectOne target:self action:@selector(changePeriod:)];
        self.period.frame=NSMakeRect(13,225,342,30);
        self.period.segmentDistribution=NSSegmentDistributionFillEqually;
        self.period.selectedSegment=0;
        [self addSubview:self.period];
        self.eventButton=[self control:NSMakeRect(10,257,348,108) name:UI(@"查看警報紀錄",@"View alert history") symbol:nil action:@selector(openEvent:) target:t];
        NSMutableArray *buttons=[NSMutableArray new];
        for(int i=0;i<3;i++){
            NSButton *button=[self control:NSMakeRect(12,402+34*i,344,34) name:UI(@"查看程序",@"Show processes") symbol:nil action:@selector(openWriter:) target:t];
            button.tag=i;[buttons addObject:button];
        }
        self.writers=buttons;
        NSButton *open=[NSButton buttonWithTitle:UI(@"開啟主視窗",@"Open window") target:t action:@selector(openOverview:)];
        open.frame=NSMakeRect(12,515,172,30);open.bezelStyle=NSBezelStyleRounded;[self addSubview:open];
        self.pauseButton=[self control:NSMakeRect(207,515,32,30) name:UI(@"暫停監測",@"Pause tracking") symbol:@"pause.fill" action:@selector(toggle:) target:t];
        [self control:NSMakeRect(252,515,32,30) name:UI(@"設定",@"Settings") symbol:@"gearshape" action:@selector(showSettings:) target:t];
        [self control:NSMakeRect(321,515,32,30) name:UI(@"結束 Mac SSD Wear",@"Quit Mac SSD Wear") symbol:@"power" action:@selector(terminate:) target:NSApp];
    }
    return self;
}
-(void)prepare{
    self.offered=nil;self.eventMode=NO;self.shownData=nil;
}
-(void)changePeriod:(NSSegmentedControl*)sender{
    self.eventMode=sender.selectedSegment==1;
    [self refresh];
}
-(void)refresh{
    NSDictionary *prior=[model[@"prior"]isKindOfClass:NSDictionary.class]?model[@"prior"]:nil;
    if(!prior)self.eventMode=NO;
    else if(![prior[@"t"]isEqual:self.offered]){
        self.offered=prior[@"t"];
        self.eventMode=[prior[@"unread"]boolValue]||[prior[@"active"]boolValue];
    }
    [self.period setEnabled:prior!=nil forSegment:1];
    [self.period setLabel:[prior[@"unread"]boolValue]?UI(@"●  待查看",@"●  New event"):UI(@"最近事件",@"Last event") forSegment:1];
    self.period.selectedSegment=self.eventMode?1:0;
    id data=self.eventMode?prior[@"report"]:model[@"recentLoad"];
    self.shownData=[data isKindOfClass:NSDictionary.class]?data:nil;
    self.eventButton.toolTip=self.eventMode?UI(@"查看當時的記憶體與磁碟寫入",@"Inspect memory and writes at the time"):UI(@"查看這段時間的程式寫入",@"Inspect writes for this interval");
    [self.eventButton setAccessibilityLabel:self.eventButton.toolTip];

    self.pauseButton.toolTip=running?UI(@"暫停監測",@"Pause tracking"):UI(@"繼續監測",@"Resume tracking");
    ((SSDPanelButton*)self.pauseButton).glyph=running?@"pause.fill":@"play.fill";self.pauseButton.needsDisplay=YES;
    [self.pauseButton setAccessibilityLabel:self.pauseButton.toolTip];
    NSArray *a=self.shownData[@"apps"];
    for(NSButton *b in self.writers){
        b.hidden=b.tag>=a.count;
        if(!b.hidden){
            b.identifier=a[b.tag][0];b.toolTip=[NSString stringWithFormat:@"%@　%@",writerTitle(b.identifier),humanBytes([a[b.tag][1] doubleValue])];
            [b setAccessibilityLabel:b.toolTip];
        }
    }
    self.needsDisplay=YES;
}
-(void)drawRect:(NSRect)dirty{
    [NSColor.windowBackgroundColor setFill];NSRectFill(self.bounds);
    NSDictionary *sys=model[@"system"],*m=liveMemory?:model[@"mem"],*report=self.shownData;
    NSArray *devices=model[@"drives"];
    NSDictionary *d=devices.count==1?devices[0]:nil;
    NSColor *primary=NSColor.labelColor,*secondary=[NSColor.labelColor colorWithAlphaComponent:.75];
    drawSmallIcon(driveMark(),NSMakeRect(10,6,58,58));
    caption(ProductName,NSMakeRect(74,11,137,22),15,NSFontWeightSemibold,primary,0);
    caption(d[@"name"]?:UI(@"內建磁碟",@"Internal drive"),NSMakeRect(212,14,139,18),11,NSFontWeightRegular,secondary,NSTextAlignmentRight);
    [lampColor(lamp.color) setFill];[[NSBezierPath bezierPathWithOvalInRect:NSMakeRect(75,40,9,9)]fill];
    NSString *state=statusTitle();
    caption(state,NSMakeRect(90,36,265,21),12,NSFontWeightRegular,primary,0);
    lineAt(68);
    double volume=[sys[@"volume"]doubleValue],physical=[m[@"physical"]doubleValue];
    double alloc=[m[@"allocated"]doubleValue],used=[m[@"used"]doubleValue];
    double disk=sys[@"available"]?volume-[sys[@"available"]doubleValue]:-1;
    double ram=m[@"inUse"]?[m[@"inUse"]doubleValue]:-1;
    ring(CGPointMake(65,111),volume>0?disk/volume:-1,@"SSD",capacityText(disk,volume,NO),NSColor.systemBlueColor,-1);
    ring(CGPointMake(184,111),physical>0?ram/physical:-1,@"RAM",capacityText(ram,physical,YES),NSColor.systemTealColor,m[@"used"]&&alloc>0?used/alloc:-1);
    NSString *temp=d[@"health"][@"temp"]?[NSString stringWithFormat:UI(@"溫度 %@ °C",@"Temp. %@ °C"),d[@"health"][@"temp"]]:@"—";
    ring(CGPointMake(303,111),d[@"health"][@"used"]?[d[@"health"][@"used"]doubleValue]/100:-1,UI(@"SSD 耗損",@"SSD wear"),temp,[d[@"health"][@"used"]intValue]>=90?NSColor.systemOrangeColor:NSColor.systemIndigoColor,-1);
    [NSColor.systemPurpleColor setStroke];
    NSBezierPath *key=[NSBezierPath bezierPathWithOvalInRect:NSMakeRect(18,193,9,9)];key.lineWidth=2;[key stroke];
    NSString *usedText=!m[@"used"]?@"—":(used>0&&used<.05*1073741824.?ramAmount(used):[NSString stringWithFormat:@"%.1f GB",round(used*10/1073741824.)/10]);
    NSString *space=!m[@"allocated"]?@"—":alloc>0?[NSString stringWithFormat:UI(@"目前配置 %g GB，可自動調整",@"Allocated %g GB · Dynamic"),alloc/1073741824.]:UI(@"尚未配置交換檔",@"No swap allocated");
    caption([UI(@"內圈 · 交換檔已用 ",@"Inner · Swap used  ")stringByAppendingString:usedText],NSMakeRect(35,180,210,18),12,NSFontWeightMedium,primary,0);
    caption(space,NSMakeRect(35,197,210,18),11,NSFontWeightRegular,secondary,0);
    caption(pressureLabel(m),NSMakeRect(229,189,122,20),11.5,NSFontWeightRegular,secondary,NSTextAlignmentRight);
    lineAt(217);
    NSDictionary *prior=self.eventMode?model[@"prior"]:nil;
    NSString *interval=report?[NSString stringWithFormat:@"%@ – %@",panelClock(report[@"t"]),panelClock(report[@"end"])]:@"—";
    long long seconds=[report[@"end"]longLongValue]/1000-[report[@"t"]longLongValue]/1000;
    NSString *scope=self.eventMode?prior[@"title"]:UI(@"讀取中",@"Checking");
    if(!self.eventMode&&seconds>0){
        if(seconds<60)scope=[NSString stringWithFormat:UI(@"近 %lld 秒",@"Last %llds"),seconds];
        else if(seconds%60)scope=[NSString stringWithFormat:UI(@"近 %lld 分 %02lld 秒",@"Last %lldm %02llds"),seconds/60,seconds%60];
        else scope=[NSString stringWithFormat:UI(@"近 %lld 分鐘",@"Last %lld min"),seconds/60];
    }
    if(self.eventMode){
        NSString *phase=[prior[@"active"]boolValue]?UI(@"持續中",@"Active"):[prior[@"ended"]longLongValue]?UI(@"已結束",@"Ended"):UI(@"已記錄",@"Saved");
        scope=[NSString stringWithFormat:@"%@ · %@",scope,phase];
        if(useEnglish&&scope.length>29){
            NSString *reason=prior[@"reason"];
            NSString *shortName=[@{@"pressure":@"Memory pressure",@"critical":@"Critical pressure",@"paging":@"Swap-outs",@"thrash":@"Heavy swapping",@"writing":@"Heavy SSD writes",@"busy":@"SSD writes",@"writer":@"Sustained writes"} objectForKey:reason?:@""]?:@"Swap-outs";
            scope=[NSString stringWithFormat:@"%@ · %@",shortName,phase];
        }
        NSDate *trigger=[NSDate dateWithTimeIntervalSince1970:[prior[@"t"]doubleValue]/1000.];
        if(![NSCalendar.currentCalendar isDateInToday:trigger]){
            NSDateComponents *parts=[NSCalendar.currentCalendar components:NSCalendarUnitMonth|NSCalendarUnitDay fromDate:trigger];
            interval=[NSString stringWithFormat:@"%ld/%ld %@–%@",(long)parts.month,(long)parts.day,[panelClock(report[@"t"])substringToIndex:5],[panelClock(report[@"end"])substringToIndex:5]];
        }
    }
    NSColor *ink=self.eventMode?lampColor([prior[@"severity"]intValue]):secondary;
    if(self.eventMode&&![prior[@"severity"]intValue])ink=secondary;
    caption(scope,NSMakeRect(17,260,185,19),useEnglish?10.5:12,NSFontWeightSemibold,ink,0);
    caption([interval stringByAppendingString:@"  ›"],NSMakeRect(195,260,157,19),11.5,NSFontWeightMedium,secondary,NSTextAlignmentRight);
    id value=report[@"b"];
    NSString *n=[value isKindOfClass:NSNumber.class]?humanBytes([value doubleValue]):@"—";
    caption(UI(@"內建 SSD 寫入",@"Internal writes"),NSMakeRect(17,282,157,18),11.5,NSFontWeightMedium,secondary,0);
    caption(n,NSMakeRect(17,301,175,27),18,NSFontWeightSemibold,primary,0);
    NSArray *series=report[@"series"];
    if(self.eventMode){
        id out=report[@"out"];
        NSString *amount=[out isKindOfClass:NSNumber.class]?ramAmount([out doubleValue]):@"—";
        caption(UI(@"記憶體換出量",@"Swapped out"),NSMakeRect(192,282,158,18),11.5,NSFontWeightMedium,secondary,NSTextAlignmentRight);
        caption(amount,NSMakeRect(180,301,170,25),17,NSFontWeightSemibold,primary,NSTextAlignmentRight);
    }else if(series.count){
        double peak=0;
        for(NSDictionary *r in series)peak=MAX(peak,1000*[r[@"b"] doubleValue]/MAX(1,[r[@"ms"]doubleValue]));
        caption([NSString stringWithFormat:UI(@"峰值 %@/s",@"Peak %@/s"),humanBytes(peak)],NSMakeRect(177,282,173,17),11.5,NSFontWeightMedium,secondary,NSTextAlignmentRight);
        NSBezierPath *wave=[NSBezierPath new];wave.lineWidth=1.7;wave.lineJoinStyle=NSLineJoinStyleRound;
        [NSColor.systemBlueColor setStroke];
        double origin=[report[@"t"]doubleValue],range=MAX(1,[report[@"ms"]doubleValue]);
        for(NSDictionary *r in series){
            CGFloat x=191+157*([r[@"end"]doubleValue]-origin)/range;
            CGFloat y=325-(peak>0?22000*[r[@"b"]doubleValue]/MAX(1,[r[@"ms"]doubleValue])/peak:0);
            if(wave.isEmpty)[wave moveToPoint:NSMakePoint(191,y)];
            [wave lineToPoint:NSMakePoint(x,y)];
        }
        [wave stroke];
    }
    NSString *left=@"",*right=@"";
    NSArray *growth=[prior[@"growth"]firstObject],*ramTop=[prior[@"ram"]firstObject];
    if(prior&&[prior[@"writer"]length]){
        left=UI(@"持續寫入",@"Sustained writes");right=writerTitle(prior[@"writer"]);
    }else if(prior&&growth.count>=2){
        left=[NSString stringWithFormat:UI(@"RAM 增量最高 · %.0f 秒",@"Most RAM growth · %.0fs"),[prior[@"growthSpan"]doubleValue]/1000.];
        right=[NSString stringWithFormat:@"%@  +%@",writerTitle(growth[0]),ramAmount([growth[1]doubleValue])];
    }else if(prior&&ramTop.count>=2){
        left=UI(@"RAM 用量最高",@"Most memory");
        right=[NSString stringWithFormat:@"%@  %@",writerTitle(ramTop[0]),ramAmount([ramTop[1]doubleValue])];
    }else if(report&&[report[@"out"]isKindOfClass:NSNumber.class]){
        left=UI(@"同期記憶體換出",@"Swapped out");
        right=ramAmount([report[@"out"]doubleValue]);
    }
    caption(left,NSMakeRect(17,339,154,18),11.5,NSFontWeightRegular,secondary,0);
    caption(right,NSMakeRect(166,339,185,18),11.5,NSFontWeightMedium,primary,NSTextAlignmentRight);
    lineAt(369);
    NSArray *writers=report[@"apps"];
    caption(UI(@"程式寫入 · 所有磁碟",@"App writes · All drives"),NSMakeRect(17,377,190,20),12,NSFontWeightMedium,secondary,0);
    id total=report[@"total"];
    if([total isKindOfClass:NSNumber.class])caption([UI(@"合計 ",@"Total ")stringByAppendingString:humanBytes([total doubleValue])],NSMakeRect(197,377,153,19),12,NSFontWeightMedium,secondary,NSTextAlignmentRight);
    if(!writers.count)caption(!running?UI(@"已暫停監測",@"Paused"):report?UI(@"這段時間沒有程式寫入紀錄",@"No process writes recorded"):UI(@"正在取得寫入量",@"Waiting for readings"),NSMakeRect(16,402,336,20),13,NSFontWeightRegular,secondary,NSTextAlignmentCenter);
    for(int i=0;i<MIN(3,writers.count);i++){
        NSArray *entry=writers[i];NSString *name=entry[0];CGFloat y=407+34*i;
        NSString *sf=@"gearshape";
        NSString *k=name.lowercaseString;
        if([k containsString:@"siriknowledge"])sf=@"waveform";
        else if([k isEqual:@"lsd"])sf=@"square.grid.2x2";
        else if([k isEqual:@"duetexpertd"])sf=@"clock";
        else if([k containsString:@"safari"]||[k containsString:@"chrome"]||[k containsString:@"firefox"])sf=@"globe";
        else if([k containsString:@"code"]||[k containsString:@"terminal"])sf=@"chevron.left.forwardslash.chevron.right";
        else if([k containsString:@"ollama"]||[k containsString:@"claude"]||[k containsString:@"chatgpt"])sf=@"cpu";
        else if([k containsString:@"spotlight"]||[k hasPrefix:@"mds"])sf=@"magnifyingglass";
        else if([k containsString:@"finder"])sf=@"folder";
        NSImage *badge=processImage(name)?:[NSImage imageWithSystemSymbolName:sf accessibilityDescription:nil];
        if(badge.isTemplate){
            NSImage *tinted=[badge copy];[tinted lockFocus];[secondary setFill];
            NSRectFillUsingOperation(NSMakeRect(0,0,tinted.size.width,tinted.size.height),NSCompositingOperationSourceAtop);
            [tinted unlockFocus];tinted.template=NO;badge=tinted;
        }
        drawSmallIcon(badge,NSMakeRect(17,y,23,23));
        caption(writerTitle(name),NSMakeRect(49,y+3,206,20),13,NSFontWeightMedium,primary,0);
        caption(humanBytes([entry[1] doubleValue]),NSMakeRect(258,y+3,92,20),13,NSFontWeightRegular,primary,NSTextAlignmentRight);
    }
    lineAt(508);[[NSColor.labelColor colorWithAlphaComponent:.15] setFill];NSRectFill(NSMakeRect(307,522,0.5,17));
}
@end
