// App icon artwork. All coordinates are in a 1024-point design space, y down.
// Compile with clang -fobjc-arc -framework Cocoa. No fonts or input bitmaps.
#import <Cocoa/Cocoa.h>
static CGContextRef g;
typedef CGPathRef Shape;
typedef struct {CGFloat x,y;} Pt;
static NSColor *ink(unsigned c, CGFloat a){
    return [NSColor colorWithSRGBRed:((c>>16)&255)/255. green:((c>>8)&255)/255. blue:(c&255)/255. alpha:a];
}
static CGFloat number(const char **s){
    char *rest;CGFloat v=strtod(*s,&rest);assert(rest!=*s);*s=rest;return v;
}
static Shape path(const char *s){
    CGMutablePathRef p=CGPathCreateMutable();
    while(*s){
        char cmd=*s++;
        if(isspace(cmd))continue;
        if(cmd=='Z'){CGPathCloseSubpath(p);continue;}
        CGFloat x=number(&s),y=number(&s);
        if(cmd=='M')CGPathMoveToPoint(p,NULL,x,y);
        else if(cmd=='L')CGPathAddLineToPoint(p,NULL,x,y);
        else if(cmd=='Q'){CGFloat a=number(&s),b=number(&s);CGPathAddQuadCurveToPoint(p,NULL,x,y,a,b);}
        else if(cmd=='C'){CGFloat a=number(&s),b=number(&s),c=number(&s),d=number(&s);CGPathAddCurveToPoint(p,NULL,x,y,a,b,c,d);}
        else abort();
    }
    return p;
}
static void fill(Shape p,int color,CGFloat alpha){
    CGContextSetFillColorWithColor(g,ink(color,alpha).CGColor);
    CGContextAddPath(g,p);CGContextFillPath(g);
}
static void strokeShape(Shape p,CGFloat w,int color,CGFloat a){
    CGContextSetLineWidth(g,w);CGContextSetStrokeColorWithColor(g,ink(color,a).CGColor);
    CGContextAddPath(g,p);CGContextStrokePath(g);
}
static void roundRect(CGFloat x,CGFloat y,CGFloat w,CGFloat h,CGFloat r,int c,CGFloat a){
    Shape p=CGPathCreateWithRoundedRect(CGRectMake(x,y,w,h),r,r,NULL);fill(p,c,a);CGPathRelease(p);
}
static void circle(CGFloat x,CGFloat y,CGFloat r,int c,CGFloat a){
    Shape p=CGPathCreateWithEllipseInRect(CGRectMake(x-r,y-r,2*r,2*r),NULL);fill(p,c,a);CGPathRelease(p);
}
static void ramp(Shape p,Pt start,Pt end,NSArray<NSNumber*> *colors){
    NSMutableArray *array=[NSMutableArray new];
    for(NSNumber *n in colors)[array addObject:(__bridge id)ink(n.intValue,1).CGColor];
    CGColorSpaceRef space=CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGGradientRef grad=CGGradientCreateWithColors(space,(__bridge CFArrayRef)array,NULL);
    CGContextSaveGState(g);CGContextAddPath(g,p);CGContextClip(g);
    CGContextDrawLinearGradient(g,grad,CGPointMake(start.x,start.y),CGPointMake(end.x,end.y),3);
    CGContextRestoreGState(g);CGGradientRelease(grad);CGColorSpaceRelease(space);
}
static void shade(Shape p,CGFloat dy,CGFloat blur,int col,CGFloat a){
    CGContextSaveGState(g);
    double scale=fabs(CGContextGetCTM(g).a);
    CGContextSetShadowWithColor(g,CGSizeMake(0,-dy*scale),blur*scale,ink(col,a).CGColor);
    fill(p,col,1);
    CGContextRestoreGState(g);
}
static void trace(const char *s,double w){
    Shape p=path(s);
    CGPoint end=CGPathGetCurrentPoint(p);
    CGContextSaveGState(g);CGContextTranslateCTM(g,0,1.6);
    strokeShape(p,w+1,0xffffff,.97);circle(end.x,end.y,w*1.83,0xffffff,1);CGContextRestoreGState(g);
    strokeShape(p,w,0x7397ba,.65);
    circle(end.x,end.y,w*1.82,0x86a7c4,1);
    circle(end.x,end.y,w*.94,0xe9f5ff,1);CGPathRelease(p);
}
static void contacts(CGFloat x,CGFloat w,int pins,int detail){
    Shape body=CGPathCreateWithRoundedRect(CGRectMake(x,731,w,61),10,10,NULL);
    ramp(body,(Pt){x,731},(Pt){x,792},@[@0x061226,@0x15283c,@0x324356]);
    strokeShape(body,3,0x0e2138,1);CGPathRelease(body);
    roundRect(x+5,772,w-10,14,4,0x081728,1);
    CGFloat dx=(w-34)/pins;
    for(int j=0;j<pins;j++){
        CGFloat px=x+11+j*dx;
        Shape pin=CGPathCreateWithRoundedRect(CGRectMake(px,745,dx*(detail?.72:.82),31),1.6,1.6,NULL);
        ramp(pin,(Pt){px,745},(Pt){px,776},@[@0xb57122,@0xffcb63,@0xffebaa,@0xe6982a]);
        CGPathRelease(pin);
    }
    roundRect(x+w-10,745,5,33,2,0x839db2,.84);
    roundRect(x+w-23,775,18,5,2,0xa4b7c3,.8);
}
static void label(int detail){
    Shape glyph=path("M29 12 C22 -5 -26 -8 -28 13 C-30 37 32 26 31 50 C30 75 -21 78 -30 58");
    Shape dee=path("M-29 1 L-29 69 L-5 69 C47 69 47 1 -5 1 Z");
    for(int i=-1;i<=1;i++){
        CGContextSaveGState(g);
        CGContextTranslateCTM(g,503+90*i,248);CGContextScaleCTM(g,.97,1.06);
        Shape p=i==1?dee:glyph;
        CGFloat weight=detail?17:20;
        CGContextSaveGState(g);CGContextTranslateCTM(g,0,2.5);
        strokeShape(p,weight+1,0xffffff,1);CGContextRestoreGState(g);
        strokeShape(p,weight,0x244363,1);CGContextRestoreGState(g);
    }
    CGPathRelease(glyph);CGPathRelease(dee);
}

// The recessed trace follows the sweep of the supplied reference: a compact bend
// just below the label, then a broad arc disappearing underneath the waveform.
static void snakeTrace(CGFloat pen){
    CGContextSaveGState(g);
    CGContextTranslateCTM(g,512,498);CGContextScaleCTM(g,1.83,1.65);CGContextTranslateCTM(g,-264,-265);
    Shape snake=path(
      "M360.5 119 C364.5 119 366 121 367.5 125 "
      "L373 141 Q375 146 372.5 150 L368.5 156 "
      "C371 174 360 187 342.5 187 "
      "C332 187 326 186 318.5 186.5 "
      "C306 187 306 202 318.5 202.5 "
      "C332 203 343 201 359 202 "
      "C381 203 395 223 390 247 "
      "C385 268 392 278 410 278 L438 278 "
      "L438 295 L410 295 "
      "C381 295 367 274 374 245 "
      "C378 228 369 218 356 218 "
      "C342 218 331 219 317.5 218.5 "
      "C285 218 285 171.5 317.5 170.5 "
      "C326 170 337 171 343 171 "
      "C351 171 354 165 352 156 "
      "L348 150 Q345.5 146 347.5 141 L353.5 125 "
      "C355 121 356.5 119 360.5 119 Z");
    CGContextSaveGState(g);CGContextTranslateCTM(g,0,1.2);
    strokeShape(snake,pen/1.72+.45,0xffffff,.96);CGContextRestoreGState(g);
    strokeShape(snake,pen/1.72,0x7697b7,.72);CGPathRelease(snake);
    Shape eyes=path("M353 145 C352 141 354 137 357.8 134 C357 139 355.8 143 353 145 Z "
                    "M368 145 C369 141 367 137 363.2 134 C364 139 365.2 143 368 145 Z");
    fill(eyes,0x446785,.93);CGPathRelease(eyes);
    CGContextRestoreGState(g);
}
static void artwork(int size, BOOL dock){
    BOOL dense=size>=256,medium=size>=96,tiny=size<=32;
    CGContextSetLineCap(g,kCGLineCapRound);CGContextSetLineJoin(g,kCGLineJoinRound);
    if(dock){
    Shape tile=path("M393 100 L631 100 C747 100 803 105 858 160 C917 218 924 277 924 394 L924 630 C924 747 917 806 858 864 C803 919 747 924 631 924 L393 924 C277 924 221 919 166 864 C107 806 100 747 100 630 L100 394 C100 277 107 218 166 160 C221 105 277 100 393 100 Z");
    shade(tile,12,24,0x001738,.28);
    ramp(tile,(Pt){330,98},(Pt){660,922},@[@0x67caff,@0x279cee,@0x1073da,@0x1455b3,@0x113679]);
    CGContextSaveGState(g);CGContextAddPath(g,tile);CGContextClip(g);
    strokeShape(tile,7,0xd2efff,.50);
    CGContextRestoreGState(g);CGPathRelease(tile);
    }else{
        // Standalone mark: keep the metal case, circuitry, pulse and soft edge shadow.
        CGContextTranslateCTM(g,512,512);
        CGContextScaleCTM(g,1.22,1.22);
        CGContextTranslateCTM(g,-512,-512);
    }
    Shape side=path("M189 648 L835 648 L835 747 Q835 813 770 813 L254 813 Q189 813 189 747 Z");
    shade(side,22,38,0x031c49,.58);
    ramp(side,(Pt){189,710},(Pt){835,710},@[@0x829ab2,@0xc6daec,@0x8eabc6,@0x748eac,@0x6685a6,@0xa3c1db,@0x456285]);
    strokeShape(side,4,0xe5f6ff,.73);CGPathRelease(side);
    Shape face=CGPathCreateWithRoundedRect(CGRectMake(203,671,618,129),41,41,NULL);
    ramp(face,(Pt){512,711},(Pt){512,802},@[@0x182c4b,@0x4f6480,@0x677f94]);
    strokeShape(face,2,0x122b50,.75);CGPathRelease(face);
    if(!tiny){
        contacts(246,283,medium?15:9,dense);
        contacts(547,151,medium?7:4,dense);
        circle(757,760,medium?19:23,0x0f2743,1);
        circle(757,760,medium?13:17,0x3fe48f,1);
        if(dense)circle(754,756,6,0xc7ffe3,.78);
    }else {
        roundRect(257,739,260,42,7,0xffce73,1);
        roundRect(554,739,136,42,7,0xffcf7c,1);circle(758,760,22,0x58ffa5,1);
    }
    Shape lid=path("M330 213 L694 213 C745 213 759 236 768 281 L834 644 C844 696 822 721 773 721 L251 721 C202 721 180 696 190 644 L256 281 C265 236 279 213 330 213 Z");
    shade(lid,9,11,0x163761,.65);
    ramp(lid,(Pt){480,219},(Pt){550,719},@[@0xffffff,@0xf1f8ff,@0xe0ebf6,@0xcbdeee]);
    CGContextSaveGState(g);CGContextAddPath(g,lid);CGContextClip(g);
    if(medium){
        const double w=dense?5:7;
        trace("M211 359 L283 359 L327 403 L400 403",w);
        trace("M212 397 L270 397 L299 426",w);
        trace("M316 191 L316 328 L356 368",w);
        trace("M195 618 L284 618 L354 548",w);
        trace("M403 729 L403 642 L450 595 L450 560",w);
        trace("M652 729 L652 655 L621 624",w);
        trace("M862 625 L725 625 L664 564",w);
        trace("M862 657 L774 657",w);
        if(dense){
            trace("M207 453 L275 453",w);
            trace("M281 232 L281 320",w);
            trace("M352 202 L352 263",w);
            trace("M200 586 L258 586 L284 560",w);
            trace("M173 656 L291 656 L354 593",w);
            trace("M357 754 L357 671 L383 645",w);
            trace("M449 740 L449 679 L484 644",w);
            trace("M610 726 L610 676",w);
            trace("M717 745 L717 661 L671 615",w);
            trace("M797 356 L756 356",w);
            trace("M820 384 L737 384",w);
            trace("M825 592 L778 592 L758 572",w);

        }
        snakeTrace(dense?4.2:5.5);
    }else if(!tiny){
        trace("M209 368 L290 368 L331 409",10);
        trace("M173 630 L310 630 L373 567",10);
        trace("M837 640 L715 640 L668 593",10);
        snakeTrace(7.5);
    }
    strokeShape(lid,12,0xffffff,.9);CGContextRestoreGState(g);
    strokeShape(lid,2,0xbbdaef,.8);CGPathRelease(lid);
    if(!tiny)label(medium);
    Shape pulse=path(tiny?"M159 508 L330 508 L392 437 L442 527 L496 340 L568 663 L636 439 L693 508 L865 508":"M159 498 L295 498 Q315 498 326 481 L348 447 Q360 428 373 448 L411 514 Q424 537 433 509 L476 407 Q488 363 501 410 L548 610 Q560 649 573 608 L626 472 Q637 443 652 470 L674 510 Q689 536 705 510 L714 501 Q721 496 736 496 L865 496");
    CGFloat width=tiny?59:medium?38:46;
    Shape pipe=CGPathCreateCopyByStrokingPath(pulse,NULL,width,kCGLineCapRound,kCGLineJoinRound,10);
    shade(pipe,6,10,0x163859,.35);
    ramp(pipe,(Pt){165,504},(Pt){865,504},@[@0x05aa67,@0x10bc72,@0x00ac9f,@0x087acc,@0x0758b3]);
    if(!tiny){
        // The outline follows the centerline. Do not stroke the self-overlapping offset curves.
        Shape core=CGPathCreateCopyByStrokingPath(pulse,NULL,width*.48,kCGLineCapRound,kCGLineJoinRound,10);
        ramp(core,(Pt){180,512},(Pt){851,512},@[@0xaeffc1,@0xb3ffef,@0x8cecff,@0x91e4ff]);
        CGPathRelease(core);
    }
    CGPathRelease(pipe);CGPathRelease(pulse);
}
static BOOL exportIcon(int side,NSString *file,BOOL dock){
    int n=MAX(1024,side*2);
    CGColorSpaceRef cs=CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    g=CGBitmapContextCreate(NULL,n,n,8,0,cs,(CGBitmapInfo)kCGImageAlphaPremultipliedLast);
    CGContextTranslateCTM(g,0,n);CGContextScaleCTM(g,n/1024.,-n/1024.);artwork(side,dock);
    CGImageRef pic=CGBitmapContextCreateImage(g);CGContextRelease(g);
    g=CGBitmapContextCreate(NULL,side,side,8,0,cs,(CGBitmapInfo)kCGImageAlphaPremultipliedLast);
    CGContextSetInterpolationQuality(g,kCGInterpolationHigh);CGContextDrawImage(g,CGRectMake(0,0,side,side),pic);CGImageRelease(pic);
    pic=CGBitmapContextCreateImage(g);CGContextRelease(g);CGColorSpaceRelease(cs);
    NSBitmapImageRep *rep=[[NSBitmapImageRep alloc]initWithCGImage:pic];CGImageRelease(pic);
    return [[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}]writeToFile:file atomically:NO];
}
int main(int argc,const char **argv){@autoreleasepool{
    if(argc!=2&&argc!=3)return 2;
    NSString *folder=[NSString stringWithUTF8String:argv[1]];
    if(argc==3&&!exportIcon(512,[NSString stringWithUTF8String:argv[2]],NO))return 1;
    for(NSNumber *x in @[@16,@32,@128,@256,@512])for(int scale=1;scale<=2;scale++)@autoreleasepool{
        NSString *file=[NSString stringWithFormat:@"icon_%@x%@%@.png",x,x,scale==1?@"":@"@2x"];
        if(!exportIcon(x.intValue*scale,[folder stringByAppendingPathComponent:file],YES))return 1;
    }
    return 0;
}}
