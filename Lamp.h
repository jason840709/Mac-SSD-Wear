#import "Language.h"
// The light is driven by the load assessment. Page history feeds the RAM graph only.
typedef NS_ENUM(int,LampColor){Unknown,Green,Orange,Red};
typedef struct { long long t; uint64_t pages; } Mark;
enum { MarkLimit=96 };
typedef struct {
    Mark samples[MarkLimit];
    int n;
    long long span,step;
    uint64_t bytes,added;
    LampColor color;
    long long warningStart,criticalStart,pressureAt;
} Lamp;
static void lampRead(Lamp *lamp,long long t,NSNumber *out,uint64_t pageSize){
    uint64_t pages=out.unsignedLongLongValue;
    int n=lamp->n;
    if(!out||!pageSize||n<0||n>MarkLimit||
       (n&&(t<=lamp->samples[n-1].t||t-lamp->samples[n-1].t>15000||pages<lamp->samples[n-1].pages))){
        *lamp=(Lamp){0};n=0;
    }
    if(!out||!pageSize)return;
    Mark *a=lamp->samples;
    lamp->step=n?t-a[n-1].t:0;
    lamp->added=n?(pages-a[n-1].pages)*pageSize:0;
    int i=0;
    while(i<n&&(t-a[i].t>60000||n-i>=MarkLimit))i++;
    if(i){memmove(a,a+i,(n-i)*sizeof(Mark));n-=i;}
    a[n++]=(Mark){t,pages};
    lamp->n=n;lamp->span=t-a[0].t;
    lamp->bytes=(pages-a[0].pages)*pageSize;
}
static void pressureRead(Lamp *v,long long t,int pressure){
    if(!v->pressureAt||t<=v->pressureAt||t-v->pressureAt>8000)v->warningStart=v->criticalStart=0;
    v->pressureAt=t;
    if(pressure==2||pressure==4){if(!v->warningStart)v->warningStart=t;}else v->warningStart=0;
    if(pressure==4){if(!v->criticalStart)v->criticalStart=t;}else v->criticalStart=0;
}
// Main window, menu popover and closed/minimized states share a single timer.
typedef struct {int memory,disk;} SamplingPlan;
static SamplingPlan planFor(BOOL mainVisible,BOOL popoverVisible){
    if(popoverVisible)return (SamplingPlan){1,3};
    if(mainVisible)return (SamplingPlan){1,5};
    return (SamplingPlan){2,30};
}
