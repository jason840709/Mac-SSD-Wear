#!/bin/bash
# Verify the real running Traditional Chinese UI. Never start a second instance.
# This navigates between views. No preferences or alerts are changed.
set -euo pipefail
cd "$(dirname "$0")/.."
for f in *.js; do node --check "$f"; done
xcrun clang -Wall -Werror -fobjc-arc -fsyntax-only -mmacosx-version-min=13.0 main.m
folder="$(mktemp -d "${TMPDIR:?}/wear-readout.XXXXXXXX")"
trap 'rm -f -- "$folder/reader"; rmdir "$folder"' EXIT
xcrun clang -Os -x objective-c -fobjc-arc -framework Cocoa -framework ApplicationServices -o "$folder/reader" - <<'OBJC'
#import <Cocoa/Cocoa.h>
#import <ApplicationServices/ApplicationServices.h>
static id attr(AXUIElementRef e,NSString *name){CFTypeRef r=NULL;AXUIElementCopyAttributeValue(e,(__bridge CFStringRef)name,&r);return CFBridgingRelease(r);}
static BOOL walk(AXUIElementRef e,int d,NSString *target){
 if(d>26)return NO;
 NSString *role=attr(e,@"AXRole");
 if([target isEqual:@"data"]&&[role isEqual:@"AXStaticText"]){
   id s=attr(e,@"AXValue");if([s isKindOfClass:NSString.class]&&[s length])puts([s UTF8String]);
 }
 if([role isEqual:@"AXCheckBox"]||[role isEqual:@"AXToggleButton"]||[role isEqual:@"AXButton"]||[role isEqual:@"AXRadioButton"]||[role isEqual:@"AXLink"]||[role isEqual:@"AXTab"]){
 NSString *s=attr(e,@"AXTitle")?:attr(e,@"AXDescription")?:@"";
 if(!s.length)s=attr(e,@"AXDescription")?:@"";
 if(([target isEqual:@"data"]||[target isEqual:@"list"])&&s.length<145)printf("%s|%s\n",role.UTF8String,s.UTF8String);
 if([target isEqual:s])return AXUIElementPerformAction(e,kAXPressAction)==0;
 }
 for(id child in attr(e,@"AXChildren"))if(walk((__bridge AXUIElementRef)child,d+1,target))return YES;
 return NO;
}
int main(int argc,const char **argv){@autoreleasepool{
 if(argc!=2||!AXIsProcessTrusted())return 2;
 NSArray *apps=[NSRunningApplication runningApplicationsWithBundleIdentifier:@"io.github.jason840709.MacSSDWear"];
 if(apps.count!=1)return 3;
 NSString *target=[NSString stringWithUTF8String:argv[1]];
 AXUIElementRef ui=AXUIElementCreateApplication([(NSRunningApplication *)apps.firstObject processIdentifier]);
 AXUIElementSetAttributeValue(ui,CFSTR("AXManualAccessibility"),kCFBooleanTrue);
 for(id w in attr(ui,@"AXWindows"))if(walk((__bridge AXUIElementRef)w,0,target))return 0;
 return [target isEqual:@"data"]?0:4;
}}
OBJC
if [[ -x /opt/anaconda3/bin/python ]];then python=/opt/anaconda3/bin/python;else python="$(command -v python3)";fi
"$python" -B - "$folder/reader" <<'PY'
import subprocess as sp,sys,time,re
exe=sys.argv[1]
def read(t):return sp.check_output([exe,t]).decode().splitlines()
def tap(t):read(t);time.sleep(.45)
def qty(s):
 v=re.search(r'(\d+(?:\.\d+)?) (B|KB|MB|GB|TB)$',s)
 if not v:return None
 unit=1000**['B','KB','MB','GB','TB'].index(v[2])
 return float(v[1])*unit,unit*10**-len(v[1].partition('.')[2])/2
def verify(s):
 i=s.index('程式排行')
 last=next(j for j in range(i,len(s)) if re.search(r' · \d+ 項　',s[j]))
 n=int(re.search(r' · (\d+) 項　',s[last])[1])
 x=s[last].split('　')[-1]
 if x=='—': assert n==0;print('no records');return
 k=next(j for j in range(i) if s[j].endswith(' · 所有磁碟') and s[j+1].startswith('每'))
 assert s[k+2]==x
 expected,tol=qty(x)
 records=[qty(z) for z in s[last+1:] if z.startswith('AXButton|') and qty(z)][:n]
 bars=[qty(z.split('　')[1]) for z in s[k+2:i] if z.startswith('AXCheckBox|') and '　' in z and qty(z.split('　')[1])]
 assert len(records)==n
 for group in (bars,records):
  assert abs(sum(v[0] for v in group)-expected)<=tol+sum(v[1] for v in group)+1,(x,len(group),sum(v[0] for v in group))
 print(len(records),len(bars),'ok',flush=True)
tap('磁碟寫入來源')
for mode in ['本 App 取樣','macOS 歷史紀錄']:
 tap(mode)
 for scope in ['1 小時','24 小時','7 天','14 天','27 週','7 個月']:
  tap(scope); print(mode,scope,end=' ',flush=True)
  verify(read('data'))
 for c in ['AI','App','macOS','其他','全部']:
  tap(c); print(mode,c,end=' ',flush=True);verify(read('data'))
tap('本 App 取樣');tap('1 小時');tap('總覽')

PY
