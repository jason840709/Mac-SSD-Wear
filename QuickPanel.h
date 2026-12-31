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
@end
@implementation SSDStatusDot
-(NSView*)hitTest:(NSPoint)pt{return nil;}
-(void)drawRect:(NSRect)rect{
    NSBezierPath *circle=[NSBezierPath bezierPathWithOvalInRect:NSInsetRect(self.bounds,.5,.5)];
    [lampColor((int)self.level) setFill];[circle fill];
    [[NSColor.blackColor colorWithAlphaComponent:.23] setStroke];circle.lineWidth=.55;[circle stroke];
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
static NSString *spanText(long long ms){
    long long seconds=ms/1000,minutes=seconds/60;
    if(minutes>=1440)return [NSString stringWithFormat:UI(@"%lld 天 %lld 小時",@"%lldd %lldh"),minutes/1440,minutes/60%24];
    if(minutes>=60)return [NSString stringWithFormat:UI(@"%lld 小時 %lld 分",@"%lldh %lldm"),minutes/60,minutes%60];
    if(minutes&&seconds%60==0)return [NSString stringWithFormat:UI(@"%lld 分鐘",@"%lld min"),minutes];
    if(minutes)return [NSString stringWithFormat:UI(@"%lld 分 %lld 秒",@"%lldm %llds"),minutes,seconds%60];
    return [NSString stringWithFormat:UI(@"%lld 秒",@"%llds"),seconds];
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
static NSArray *quickWriters(void){
    NSDictionary *last=model[@"last"];
    return [last isKindOfClass:NSDictionary.class]?last[@"apps"]:@[];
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
-(void)refresh;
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
    if((self=[super initWithFrame:NSMakeRect(0,0,368,466)])){
        [self control:NSMakeRect(10,8,348,56) name:UI(@"開啟總覽",@"Open overview") symbol:nil action:@selector(openOverview:) target:t];
        [self control:NSMakeRect(5,72,119,112) name:UI(@"查看磁碟空間",@"Show disk usage") symbol:nil action:@selector(openDrive:) target:t];
        [self control:NSMakeRect(125,72,118,112) name:UI(@"查看記憶體",@"Show memory") symbol:nil action:@selector(showMemory:) target:t];
        [self control:NSMakeRect(244,72,119,112) name:UI(@"查看 SSD 耗損",@"Show SSD wear") symbol:nil action:@selector(openDrive:) target:t];
        [self control:NSMakeRect(10,183,348,32) name:UI(@"紫色內圈顯示交換檔使用比例，macOS 會依需要調整容量。",@"The inner ring shows swap use. macOS adjusts the allocation as needed.") symbol:nil action:@selector(showMemory:) target:t];
        [self control:NSMakeRect(10,220,348,58) name:UI(@"查看內建 SSD 寫入量",@"Show internal SSD writes") symbol:nil action:@selector(openOverview:) target:t];
        NSMutableArray *buttons=[NSMutableArray new];
        for(int i=0;i<3;i++){
            NSButton *button=[self control:NSMakeRect(12,312+34*i,344,34) name:UI(@"查看程序",@"Show processes") symbol:nil action:@selector(openWriter:) target:t];
            button.tag=i;[buttons addObject:button];
        }
        self.writers=buttons;
        NSButton *open=[NSButton buttonWithTitle:UI(@"開啟主視窗",@"Open window") target:t action:@selector(openOverview:)];
        open.frame=NSMakeRect(12,425,172,30);open.bezelStyle=NSBezelStyleRounded;[self addSubview:open];
        self.pauseButton=[self control:NSMakeRect(207,425,32,30) name:UI(@"暫停監測",@"Pause tracking") symbol:@"pause.fill" action:@selector(toggle:) target:t];
        [self control:NSMakeRect(252,425,32,30) name:UI(@"設定",@"Settings") symbol:@"gearshape" action:@selector(showSettings:) target:t];
        [self control:NSMakeRect(321,425,32,30) name:UI(@"結束 Mac SSD Wear",@"Quit Mac SSD Wear") symbol:@"power" action:@selector(terminate:) target:NSApp];
    }
    return self;
}
-(void)refresh{
    self.pauseButton.toolTip=running?UI(@"暫停監測",@"Pause tracking"):UI(@"繼續監測",@"Resume tracking");
    ((SSDPanelButton*)self.pauseButton).glyph=running?@"pause.fill":@"play.fill";self.pauseButton.needsDisplay=YES;
    [self.pauseButton setAccessibilityLabel:self.pauseButton.toolTip];
    NSArray *a=quickWriters();
    for(NSButton *b in self.writers){
        b.hidden=b.tag>=a.count;
        if(!b.hidden){
            b.identifier=a[b.tag][0];b.toolTip=[NSString stringWithFormat:@"%@　%@",b.identifier,humanBytes([a[b.tag][1] doubleValue])];
            [b setAccessibilityLabel:b.toolTip];
        }
    }
    self.needsDisplay=YES;
}
-(void)drawRect:(NSRect)dirty{
    [NSColor.windowBackgroundColor setFill];NSRectFill(self.bounds);
    NSDictionary *sys=model[@"system"],*m=liveMemory?:model[@"mem"],*hour=model[@"lastHour"];
    NSArray *devices=model[@"drives"];
    NSDictionary *d=devices.count==1?devices[0]:nil;
    NSColor *primary=NSColor.labelColor,*secondary=[NSColor.labelColor colorWithAlphaComponent:.75];
    drawSmallIcon(driveMark(),NSMakeRect(10,6,58,58));
    caption(ProductName,NSMakeRect(74,11,137,22),15,NSFontWeightSemibold,primary,0);
    caption(d[@"name"]?:UI(@"內建磁碟",@"Internal drive"),NSMakeRect(212,14,139,18),11,NSFontWeightRegular,secondary,NSTextAlignmentRight);
    [lampColor(lamp.color) setFill];[[NSBezierPath bezierPathWithOvalInRect:NSMakeRect(75,40,9,9)]fill];
    NSString *state=running?lampText(lamp.color):UI(@"已暫停監測",@"Paused");
    if(lamp.color)state=[NSString stringWithFormat:UI(@"最近 %.0f 秒 · %@%@",@"Last %.0f s · %@%@"),MAX(1.,round(lamp.step/1000.)),state,lamp.added?[@" " stringByAppendingString:ramAmount(lamp.added)]:@""];
    caption(state,NSMakeRect(90,36,265,21),12,NSFontWeightRegular,primary,0);
    lineAt(68);
    double volume=[sys[@"volume"]doubleValue],physical=[m[@"physical"]doubleValue];
    double alloc=[m[@"allocated"]doubleValue],used=[m[@"used"]doubleValue];
    double disk=sys[@"available"]?volume-[sys[@"available"]doubleValue]:-1;
    double ram=m[@"inUse"]?[m[@"inUse"]doubleValue]:-1;
    ring(CGPointMake(65,111),volume>0?disk/volume:-1,@"SSD",capacityText(disk,volume,NO),NSColor.systemBlueColor,-1);
    ring(CGPointMake(184,111),physical>0?ram/physical:-1,@"RAM",capacityText(ram,physical,YES),NSColor.systemTealColor,m[@"used"]&&alloc>0?used/alloc:-1);
    NSString *temp=d[@"health"][@"temp"]?[NSString stringWithFormat:@"%@ °C",d[@"health"][@"temp"]]:@"—";
    ring(CGPointMake(303,111),d[@"health"][@"used"]?[d[@"health"][@"used"]doubleValue]/100:-1,UI(@"SSD 耗損",@"SSD wear"),temp,[d[@"health"][@"used"]intValue]>=90?NSColor.systemOrangeColor:NSColor.systemIndigoColor,-1);
    [NSColor.systemPurpleColor setStroke];
    NSBezierPath *key=[NSBezierPath bezierPathWithOvalInRect:NSMakeRect(18,193,9,9)];key.lineWidth=2;[key stroke];
    NSString *usedText=!m[@"used"]?@"—":(used>0&&used<.05*1073741824.?ramAmount(used):[NSString stringWithFormat:@"%.1f GB",round(used*10/1073741824.)/10]);
    NSString *space=!m[@"allocated"]?@"—":alloc>0?[NSString stringWithFormat:UI(@"目前配置 %g GB，可自動調整",@"Allocated %g GB · Dynamic"),alloc/1073741824.]:UI(@"尚未配置交換檔",@"No swap allocated");
    caption([UI(@"內圈 · 交換檔已用 ",@"Inner · Swap used  ")stringByAppendingString:usedText],NSMakeRect(35,180,210,18),12,NSFontWeightMedium,primary,0);
    caption(space,NSMakeRect(35,197,210,18),11,NSFontWeightRegular,secondary,0);
    caption(pressureLabel(m),NSMakeRect(229,189,122,20),11.5,NSFontWeightRegular,secondary,NSTextAlignmentRight);
    lineAt(217);
    long long ms=[hour[@"ms"]longLongValue];
    NSString *head=ms&&ms<3540000?[NSString stringWithFormat:UI(@"SSD 近 1 小時 · 僅 %@",@"SSD · Last hour · %@"),spanText(ms)]:UI(@"內建 SSD · 近 1 小時",@"Internal SSD · Last hour");
    caption(head,NSMakeRect(17,227,195,19),11.5,NSFontWeightMedium,secondary,0);
    caption(ms?humanBytes([hour[@"b"]doubleValue]):@"—",NSMakeRect(17,245,184,28),18,NSFontWeightSemibold,primary,0);
    NSArray *series=model[@"recent"];double peak=0;
    for(NSDictionary *r in series)peak=MAX(peak,[r[@"b"] doubleValue]/MAX(1,[r[@"ms"]doubleValue]));
    NSBezierPath *wave=[NSBezierPath new];wave.lineWidth=1.8;wave.lineJoinStyle=NSLineJoinStyleRound;
    [NSColor.systemBlueColor setStroke];[NSColor.systemBlueColor setFill];
    NSDictionary *first=series.firstObject,*last=series.lastObject;
    double origin=[first[@"t"]doubleValue],range=MAX(1,[last[@"end"]doubleValue]-origin);
    for(NSUInteger j=0;j<series.count;j++){
        NSDictionary *r=series[j];CGFloat x=214+135*([r[@"end"]doubleValue]-origin)/range;
        CGFloat y=269-(peak>0?24*[r[@"b"] doubleValue]/[r[@"ms"]doubleValue]/peak:0);
        if(!j)[wave moveToPoint:NSMakePoint(x,y)];else [wave lineToPoint:NSMakePoint(x,y)];
        if(j==series.count-1)[[NSBezierPath bezierPathWithOvalInRect:NSMakeRect(x-2.5,y-2.5,5,5)]fill];
    }
    [wave stroke];
    if(first&&last){
       NSString *period=spanText([last[@"end"]longLongValue]-[first[@"t"]longLongValue]);
       caption([NSString stringWithFormat:UI(@"寫入速率 · %@",@"Write rate · %@"),period],NSMakeRect(207,225,143,17),11,NSFontWeightRegular,secondary,NSTextAlignmentRight);
    }
    lineAt(282);
    caption(UI(@"程式寫入 · 所有磁碟",@"App writes · All drives"),NSMakeRect(17,290,181,20),12,NSFontWeightMedium,secondary,0);
    NSArray *writers=quickWriters();
    if(writers.count){
        caption([NSString stringWithFormat:UI(@"取樣 %@",@"Sample %@"),spanText([model[@"last"][@"ms"]longLongValue]+500)],NSMakeRect(200,290,150,19),12,NSFontWeightRegular,secondary,NSTextAlignmentRight);
    }else caption(running?UI(@"尚無可辨認的程序寫入",@"No identified writes"):UI(@"已暫停監測",@"Paused"),NSMakeRect(16,350,336,20),13,NSFontWeightRegular,secondary,NSTextAlignmentCenter);
    for(int i=0;i<MIN(3,writers.count);i++){
        NSArray *entry=writers[i];NSString *name=entry[0];CGFloat y=317+34*i;
        NSString *sf=@"app";
        NSString *k=name.lowercaseString;
        if([k containsString:@"safari"]||[k containsString:@"chrome"]||[k containsString:@"firefox"])sf=@"globe";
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
        caption(name,NSMakeRect(49,y+3,206,20),13,NSFontWeightMedium,primary,0);
        caption(humanBytes([entry[1] doubleValue]),NSMakeRect(258,y+3,92,20),13,NSFontWeightRegular,primary,NSTextAlignmentRight);
    }
    lineAt(418);[[NSColor.labelColor colorWithAlphaComponent:.15] setFill];NSRectFill(NSMakeRect(307,432,0.5,17));
}
@end
