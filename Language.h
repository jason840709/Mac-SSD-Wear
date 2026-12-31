#pragma once
#import <Cocoa/Cocoa.h>
static NSString *const ProductName=@"Mac SSD Wear";
static NSString *const ProjectURL=@"https://github.com/jason840709/Mac-SSD-Wear";
static NSString *languageMode;
static BOOL useEnglish;
#define UI(zh,en) (useEnglish ? (en) : (zh))
static inline void chooseLanguage(NSString *value){
    languageMode=[@[@"en",@"zh-Hant",@"auto"] containsObject:value?:@""]?value:@"auto";
    NSString *preferred=[languageMode isEqual:@"auto"]?NSLocale.preferredLanguages.firstObject:languageMode;
    useEnglish=![preferred.lowercaseString hasPrefix:@"zh"];
}
static inline NSImage *driveMark(void){
    static NSImage *icon;
    if(!icon){
        NSString *path=[NSBundle.mainBundle pathForResource:@"Drive" ofType:@"png"];
        if(path)icon=[[NSImage alloc]initWithContentsOfFile:path];
    }
    return icon;
}
static inline NSString *releaseNumber(void){
    return NSBundle.mainBundle.infoDictionary[@"CFBundleShortVersionString"]?:@"";
}
static inline NSString *buildNumber(void){
    return NSBundle.mainBundle.infoDictionary[@"CFBundleVersion"]?:@"";
}
static inline NSURL *webLocation(BOOL version){
    return [NSURL URLWithString:version?[ProjectURL stringByAppendingFormat:@"/releases/tag/v%@",releaseNumber()]:ProjectURL];
}
