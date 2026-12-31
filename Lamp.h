#import "Language.h"
// A rolling sample of completed swap-out pages, independent of space currently occupied.
typedef NS_ENUM(int,LampColor){Unknown,Green,Orange,Red};
typedef struct { long long t; uint64_t pages; } Mark;
typedef struct { Mark samples[40];int n;long long span;uint64_t bytes;LampColor color; } Lamp;
static void lampRead(Lamp *lamp,long long t,NSNumber *out,uint64_t pageSize,uint64_t threshold){
    uint64_t pages=out.unsignedLongLongValue;
    int n=lamp->n;
    if(!out||!pageSize||!threshold||n<0||n>=40||(n&&(t<=lamp->samples[n-1].t||t-lamp->samples[n-1].t>15000||pages<lamp->samples[n-1].pages))){
        *lamp=(Lamp){0};n=0;
    }
    if(!out||!pageSize||!threshold)return;
    lamp->samples[n++]=(Mark){t,pages};
    while(n>1&&t-lamp->samples[0].t>61000){
        memmove(lamp->samples,lamp->samples+1,(n-1)*sizeof(Mark));n--;
    }
    lamp->n=n;
    lamp->span=t-lamp->samples[0].t;
    lamp->bytes=(pages-lamp->samples[0].pages)*pageSize;
    lamp->color=n<2?Unknown:!lamp->bytes?Green:lamp->bytes>=threshold?Red:Orange;
}
static NSString *lampText(LampColor c){
    switch(c){
        case Green:return UI(@"沒有新增換出",@"No swap-outs");
        case Orange:return UI(@"記憶體換出中",@"Swapping out");
        case Red:return UI(@"記憶體大量換出",@"Heavy swap-outs");
        default:return UI(@"正在取得換出資料",@"Waiting for data");
    }
}
