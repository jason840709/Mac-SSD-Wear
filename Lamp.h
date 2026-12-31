#import "Language.h"
// Hue describes the last completed interval. The minute total grades a
// positive interval only. Keeping a swap file open never changes the light.
typedef NS_ENUM(int,LampColor){Unknown,Green,Orange,Red};
typedef struct { long long t; uint64_t pages; } Mark;
enum { MarkLimit=96 };
typedef struct {
    Mark samples[MarkLimit];
    int n;
    long long span,step;
    uint64_t bytes,added;
    LampColor color;
    BOOL above;
} Lamp;
static void lampRead(Lamp *lamp,long long t,NSNumber *out,uint64_t pageSize,uint64_t threshold){
    uint64_t pages=out.unsignedLongLongValue;
    int n=lamp->n;
    if(!out||!pageSize||!threshold||n<0||n>MarkLimit||
       (n&&(t<=lamp->samples[n-1].t||t-lamp->samples[n-1].t>15000||pages<lamp->samples[n-1].pages))){
        *lamp=(Lamp){0};n=0;
    }
    if(!out||!pageSize||!threshold)return;
    Mark *a=lamp->samples;
    lamp->step=n?t-a[n-1].t:0;
    lamp->added=n?(pages-a[n-1].pages)*pageSize:0;
    int i=0;
    while(i<n&&(t-a[i].t>60000||n-i>=MarkLimit))i++;
    if(i){memmove(a,a+i,(n-i)*sizeof(Mark));n-=i;}
    a[n++]=(Mark){t,pages};
    lamp->n=n;lamp->span=t-a[0].t;
    lamp->bytes=(pages-a[0].pages)*pageSize;
    lamp->above=lamp->bytes>=threshold;
    lamp->color=n<2?Unknown:!lamp->added?Green:lamp->above?Red:Orange;
}
static NSString *lampText(LampColor c){
    switch(c){
        case Green:return UI(@"沒有新增換出",@"No new swap-outs");
        case Orange:return UI(@"記憶體有換出",@"New swap-outs");
        case Red:return UI(@"記憶體大量換出",@"Heavy swap-outs");
        default:return UI(@"等待換出資料",@"Waiting for data");
    }
}
// Main window, menu popover and closed/minimized states share a single timer.
typedef struct {int memory,disk;} SamplingPlan;
static SamplingPlan planFor(BOOL mainVisible,BOOL popoverVisible){
    if(popoverVisible)return (SamplingPlan){1,3};
    if(mainVisible)return (SamplingPlan){1,5};
    return (SamplingPlan){2,30};
}
