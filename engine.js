'use strict';
const evidence=typeof module!=='undefined'?require('./endurance'):driveEvidence;
const H=3600000,GB=1e9;
const defaults={hour:10,day:60,temp:70,wear:90,big:2,growth:2,tbw:0,days:200,red:384,writeRate:20,notify:false,background:true,imports:true,hints:true};
function settings(o={}){
  const out={...defaults};
  for(const k of Object.keys(out)){
    const n=o?.[k];
    if(typeof out[k]==='boolean'){if(typeof n==='boolean')out[k]=n;continue}
    if(!Number.isFinite(n)||n<0||n>({temp:120,wear:100,days:365,red:8192,writeRate:5000}[k]||100000))continue;
    if((k==='red'||k==='days'||k==='writeRate')&&(!Number.isInteger(n)||n<1))continue;
    out[k]=n;
  }
  return out;
}
function day(t){const d=new Date(t);return d.setHours(0,0,0,0)}
function hour(t){const d=new Date(t);return t-d.getMinutes()*60000-d.getSeconds()*1000-d.getMilliseconds()}
function shift(t,n){const d=new Date(t);return d.setDate(d.getDate()+n)}
function week(t){return shift(day(t),-((new Date(t).getDay()+6)%7))}
function month(t,i){const d=new Date(t);return +new Date(d.getFullYear(),d.getMonth()+i,1)}
function delta(a,b){
  if(!a||!b||!Object.keys(a).length||Object.keys(a).length!==Object.keys(b).length)return null;
  let total=0;
  for(const [k,n] of Object.entries(a)){
    if(!Number.isFinite(n)||!Number.isFinite(b[k])||n<b[k])return null;
    total+=n-b[k];
  }
  return total;
}
function rank(m,n=Infinity){return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,n)}
const dict=()=>Object.create(null);
function add(m,k,n){m[k]=(m[k]||0)+n}
function bounds(t,scale){
  const d=day(t),m=week(t);
  switch(scale){
    case 'one':
    case 'hour':{
      const width=scale==='one'?H:24*H,step=scale==='one'?300000:H;
      const start=t-width,edges=[start];
      for(let a=hour(start);a<t;a+=step)if(a>start)edges.push(a);
      return [...edges,t];
    }
    case 'week':return Array.from({length:28},(_,i)=>shift(m,(i-26)*7));
    case 'month':return Array.from({length:8},(_,i)=>month(t,i-6));
    case 'day':return Array.from({length:15},(_,i)=>shift(d,i-13));
    default:return Array.from({length:8},(_,i)=>shift(d,i-6));
  }
}
// Legacy records store Chinese messages. Localize the fixed templates at
// display time, retaining the original message and drive names in storage.
function alertText(text,english){
 if(!english||typeof text!=='string')return text;
 return text
   .replace(/^最近一小時，內建 SSD 記錄到的寫入量已達 (.+) GB。$/,'Recorded internal SSD writes in the last hour reached $1 GB.')
   .replace(/^今天內建 SSD 記錄到的寫入量已達 (.+) GB。$/,'Recorded internal SSD writes since midnight reached $1 GB.')
   .replace(/^記憶體大量換出，最近 (.+) 秒已換出 (.+) MiB。$/,'Heavy swap activity. $2 MiB swapped out in $1 seconds.')
   .replace(/^監看資料夾出現 (.+) GB 的檔案。$/,'A $1 GB file appeared in the watched folder.')
   .replace(/^最近一小時，監看資料夾的檔案共增加約 (.+) GB。$/,'Files in the watched folder grew by about $1 GB in the last hour.')
   .replace(/ 溫度達 (.+) °C。$/,' reached $1 °C.')
   .replace(/ 耗損達 (.+)%。$/,' reached $1% wear.')
   .replace(/ 回報 SMART 重大警告，請先備份重要檔案。$/,' reported a critical SMART warning. Back up important files.')
   .replace(/ 回報硬體警告，請先備份重要檔案。$/,' reported a hardware warning. Back up important files.')
   .replace(/^最近一小時寫入 (.+) GB$/,'Last hour: $1 GB written')
   .replace(/^今天已寫入 (.+) GB$/,'Today: $1 GB written')
   .replace(/^監看資料夾出現大檔案，大小為 (.+) GB。$/,'Large file in the watched folder ($1 GB).')
   .replace(/^監看資料夾一小時內新增約 (.+) GB。$/,'Files grew by about $1 GB in one hour.')
   .replace(/ 回報 NVMe 警告，請先備份重要檔案。$/,' reported an NVMe warning. Back up important files.')
   .replace(/ 溫度達 (.+) °C$/,' reached $1 °C.').replace(/ 耗損達 (.+)%$/,' reached $1% wear.');
}
// Minute totals are needed only where a moving boundary cuts through a clock hour.
// Never spread an old hourly observation over minutes that were never measured.
function mergeParts(list,entries,f,from,to){
  const byKey=new Map((list||[]).map(v=>[JSON.stringify([v.name,v.exe,v.rel]),v]));
  for(const [k,v] of entries){
    const x=byKey.get(k)||{...v,b:0,peak:0};
    x.b+=v.b*f;
    if(v.b>x.peak){x.peak=v.b;x.from=from;x.to=to;x.pid=v.pid}
    x.hints=[...new Set([...x.hints,...v.hints])];byKey.set(k,x);
  }
  return [...byKey.values()].sort((a,b)=>b.b-a.b).slice(0,150);
}
function sliceRow(r,a,b,includeApps=true){
  if(!r||b<=a)return null;
  if(a<=r.t&&b>=r.t+H||r.start>=a&&r.stop<=b&&r.ms>0)return r;
  const row={t:a,b:0,ms:0,procMs:0,ext:0,ems:0,apps:[],detail:[]};
  const writers=dict();
  for(const m of r.minutes||[]){
    if(m.start<a||m.stop>b)continue;
    row.start??=m.start;row.stop=m.stop;
    row.ms+=m.ms;row.b+=m.b;row.procMs+=m.procMs;
    row.ext+=m.ext;row.ems+=m.ems;
    if(m.pages!=null){row.pages=(row.pages||0)+m.pages;row.pms=(row.pms||0)+(m.pms??m.ms)}
    if(m.access)row.access=m.access;
    if(includeApps){
      for(const [key,n] of m.apps)add(writers,key,n);
      if(m.detail)row.detail.push(...m.detail);
    }
  }
  if(row.start==null)return null;
  row.apps=rank(writers);
  return row;
}
function recordMinute(r,a,b,elapsed,amount,ext,pages,proc,writers,details,from,to,access){
  const list=r.minutes??=[];
  for(let start=a;start<b;){
    const minute=Math.floor(start/60000),stop=Math.min(b,(minute+1)*60000),dt=stop-start;
    let m=list.at(-1);
    if(!m||Math.floor(m.start/60000)!==minute||start<m.stop){
      m={start,stop,b:0,ms:0,procMs:0,ext:0,ems:0,apps:[]};list.push(m);
    }
    m.stop=stop;
    if(amount!==null){m.b+=amount*dt/elapsed;m.ms+=dt}
    if(ext!==null){m.ext+=ext*dt/elapsed;m.ems+=dt}
    if(pages!==null){m.pages=(m.pages||0)+pages*dt/elapsed;m.pms=(m.pms||0)+dt}
    if(access)m.access=access;
    if(proc)m.procMs+=dt;
    const apps=Object.assign(dict(),Object.fromEntries(m.apps));
    for(const [key,n] of writers)add(apps,key,n*dt/elapsed);
    m.apps=Object.entries(apps);
    if(details.length)m.detail=mergeParts(m.detail,details,dt/elapsed,from,to);
    start=stop;
  }
}
// PowerLog attributes an interval to its end. At the leading edge of a
// rolling window use individual records when available, never the whole hour.
function systemSlice(source,h,a,b,cutoff=-Infinity){
  if(!source||b<=a)return null;
  if(h>=a&&source.end<=b&&source.start>=cutoff)return source;
  if(!source.tail)return source.start>=Math.max(a,cutoff)&&source.end<=b?source:null;
  const x={apps:dict(),start:Infinity,end:0};
  for(const [key,n,from,to] of source.tail){
    if(to<=a||to>b||from<cutoff)continue;
    const previous=x.apps[key]||[0,0,0,0];
    x.apps[key]=n>previous[1]?[previous[0]+n,n,from,to]:[previous[0]+n,...previous.slice(1)];
    x.start=Math.min(x.start,from);x.end=Math.max(x.end,to);
  }
  for(const [from,to,pages] of source.swapTail||[]){
    if(to<=a||to>b||from<cutoff)continue;
    x.pages=(x.pages||0)+pages;
    if(pages>(x.peakOut||0)){
      x.peakOut=pages;x.from=from;x.to=to;
      if(source.to===to)x.memory=source.memory;
    }
  }
  return x.end>0?x:null;
}
// Rates use measured elapsed time. A frame is the interval between two
// successful reads. Never stretch a short burst over an unobserved gap.
const MINUTE=60000,MiB=1048576;
function tailFrames(all,width){
  const end=all.at(-1)?.end;
  let i=all.length;
  while(i>0&&all[i-1].end>end-width)i--;
  return all.slice(i);
}
function activityWindow(frames){
  if(!frames.length)return null;
  const apps=dict(),activeTime=dict(),first=frames[0],last=frames.at(-1);
  let b=0,ext=0,out=0,input=0,procMs=0;
  for(const f of frames){
    if(f.b==null)b=null;else if(b!=null)b+=f.b;
    if(f.ext==null)ext=null;else if(ext!=null)ext+=f.ext;
    if(f.out==null)out=null;else if(out!=null)out+=f.out;
    if(f.input==null)input=null;else if(input!=null)input+=f.input;
    procMs+=f.procMs||0;
    for(const [name,v] of f.apps||[]){
      add(apps,name,v);
      if(v>=5000*f.ms)add(activeTime,name,f.ms);
    }
  }
  const ms=last.end-first.t;
  return {t:first.t,end:last.end,ms,b,ext,out,input,procMs,apps:rank(apps),
          activeTime,rate:b==null?null:b/ms/1000};
}
function loadAssessment(frames,c){
  const last=frames.at(-1);
  if(!last)return {level:0};
  const critical=c.writeRate,moderate=critical/2;
  const minute=tailFrames(frames,MINUTE),w=activityWindow(minute);
  const duration=(a,test)=>a.reduce((ms,f)=>ms+(test(f)?f.ms:0),0);
  const flowing=(f,limit)=>f.b!=null&&f.b>=limit*1000*f.ms;
  function sustained(span,limit,minimum){
    const a=span===MINUTE?minute:tailFrames(frames,span);
    if(last.end-a[0].t<span||!flowing(last,minimum)||a.length<3)return false;
    const z=span===MINUTE?w:activityWindow(a);
    return z.rate>=limit&&duration(a,f=>flowing(f,minimum))>=z.ms*.75;
  }
  const hit=(level,reason,width,writer)=>({level,reason,width,writer:writer||''});
  if(last.pressure===4&&last.criticalMs>=30000)return hit(3,'critical',30000);
  // Pressure and two-way paging are independent of the drive byte counter.
  const busySwap=w.ms>=MINUTE&&w.out>=c.red*MiB&&last.out>0&&
    minute.filter(f=>f.out>0).length>=3&&duration(minute,f=>f.out>0)>=w.ms*2/3;
  if(busySwap&&last.pressure>=2&&last.warningMs>=MINUTE&&w.input>=c.red*MiB/4&&
     minute.filter(f=>f.input>0).length>=3)return hit(3,'thrash',MINUTE);
  if(sustained(3*MINUTE,critical,moderate)&&sustained(MINUTE,critical*.75,moderate))return hit(3,'writing',3*MINUTE);
  // A slower, consistent writer is interesting even without a visible stall.
  // A busy external drive prevents naming a writer for this rule.
  if(frames[0].t<=last.end-5*MINUTE&&flowing(last,5)){
    const a=tailFrames(frames,5*MINUTE),z=activityWindow(a);
    if(z.rate>=5&&z.ext!=null&&z.ext<=z.b*.1&&z.procMs===z.ms&&
       duration(a,f=>flowing(f,5))>=.8*z.ms){
      const leader=z.apps.find(([k,n])=>n>=5000*z.ms&&z.activeTime[k]>=.8*z.ms&&
        last.apps.some(([name,b])=>name===k&&b>=5000*last.ms));
      if(leader){
        const high=leader[1]>=10000*z.ms&&duration(a,f=>f.apps.some(([name,n])=>name===leader[0]&&n>=8000*f.ms))>=z.ms*.75;
        return hit(high?3:2,'writer',5*MINUTE,leader[0]);
      }
    }
  }
  if(last.pressure>=2&&last.warningMs>=30000)return hit(2,'pressure',30000);
  if(busySwap)return hit(2,'paging',MINUTE);
  if(sustained(MINUTE,moderate,moderate/2))return hit(2,'busy',MINUTE);
  return hit(w.b==null&&last.pressure==null?0:1,'normal',0);
}
function loadName(k,en){
 const words={
  normal:['負載正常','Normal load'],pressure:['記憶體壓力偏高','Elevated memory pressure'],
  critical:['記憶體壓力危急','Critical memory pressure'],thrash:['記憶體頻繁換入換出','Heavy two-way swapping'],
  paging:['記憶體持續換出','Sustained swap-outs'],writing:['內建 SSD 持續大量寫入','Sustained heavy SSD writes'],
  busy:['內建 SSD 寫入偏高','Elevated SSD writes'],writer:['程式持續寫入','Sustained process writes']
 };
 return (words[k]||['正在讀取負載','Checking load'])[en?1:0];
}
function snapshotWindow(frames){
 const v=activityWindow(frames);
 if(!v)return null;
 v.detail=[];v.access=frames.at(-1).access||null;v.ems=v.ext==null?0:v.ms;
 v.pms=v.out==null?0:v.ms;
 v.pages=frames.some(f=>f.pages==null)?null:frames.reduce((s,f)=>s+f.pages,0);
 delete v.activeTime;
 v.series=frames.filter(f=>f.b!=null).map(({t,end,ms,b})=>({t,end,ms,b}));
 v.total=v.apps.reduce((s,r)=>s+r[1],0);
 return v;
}


// Review complete clock minutes already saved by this app. No reconstructed
// seconds, VM pressure or new alert events. Only adjacent observations count.
function steadyHistory(rows,t){
 const list=[],blocks=[];
 for(let h=hour(t-24*H);h<=t;h+=H){
   for(const m of rows[h]?.minutes||[]){
     if(m.start<t-24*H||m.stop>t||m.ms!==MINUTE||m.stop-m.start!==MINUTE||
        m.procMs!==MINUTE||m.ems!==MINUTE)continue;
     if(list.length&&list.at(-1).end!==m.start)list.length=0;
     list.push({t:m.start,end:m.stop,b:m.b,ext:m.ext,apps:m.apps,ms:m.ms,procMs:m.procMs,pages:m.pages,access:m.access});
     if(list.length>5)list.shift();
     if(list.length<5||m.b<5*1e6*60)continue;
     const view=activityWindow(list);
     if(view.rate<5||view.ext>view.b*.1||list.filter(f=>f.b>=300e6).length<4)continue;
     for(const [name,n] of view.apps){
       if(n<1500e6||view.activeTime[name]<4*MINUTE||!m.apps.some(v=>v[0]===name&&v[1]>=300e6))continue;
       let first=list.findIndex(f=>f.apps.some(v=>v[0]===name&&v[1]>=300e6));
       const segment=list.slice(first);
       const previous=blocks.find(r=>r.name===name&&r.frames.at(-1).end>=segment[0].t);
       if(previous){
         const until=previous.frames.at(-1).end;
         previous.frames.push(...segment.filter(f=>f.t>=until));
       }else blocks.push({name,frames:segment.slice()});
     }
   }
 }
 return blocks.filter(x=>x.frames.length>=5).map(({name,frames})=>{
   const w=snapshotWindow(frames);
   return {name,t:w.t,end:w.end,ms:w.ms,b:w.b,written:w.apps.find(a=>a[0]===name)[1],snapshot:w};
 }).sort((a,b)=>b.end-a.end);
}


function visibleAlert(r,english){
  if(r.key==='load'){
    const {report,...meta}=r;
    return {...meta,message:loadName(r.reason,english),
      io:{from:report.t,to:report.end,internal:report.b,other:report.ext,total:report.total,writers:report.apps.slice(0,5)},
      incoming:report.input,outgoing:report.out,rate:report.rate};
  }
  // 3.1 stored a sentence, not a numeric event. Decode known messages on
  // display without editing the original record or inventing an old limit.
  if(r.key==='swap'){
    const old=r.message?.match(/最近 ([\d.]+) 秒已換出 ([\d.]+) MiB/);
    const window=r.window||(old?Number(old[1])*1000:null),bytes=r.bytes??(old?Number(old[2])*1048576:null);
    if(window>0&&bytes!=null){
      const mb=+(bytes/1048576).toFixed(1),seconds=Math.max(1,Math.round(window/1000));
      const message=english?'Heavy swap-outs · '+mb+' MB in '+seconds+'s':'記憶體大量換出 · '+seconds+' 秒內換出 '+mb+' MB';
      return {...r,window,bytes,message};
    }
  }
  if(r.key==='hour'&&r.message){
    const amount=r.message.match(/([\d.]+) GB/);
    if(amount)return {...r,message:(english?'Last hour · Internal SSD ':'近 1 小時內建 SSD 寫入 ')+amount[0]};
  }
  const message=alertText(r.message,english);
  if(!english&&r.key==='growth')return {...r,message:message.replace('監看資料夾的檔案共增加約','監看資料夾內的檔案增量合計約')};
  return {...r,message};
}
function createMonitor(){
  let english=false;
  let recentRAM=[],s,prev,drives=[],state='baseline',changes=[],sizes=new Map(),active=new Set(),notes=[],samples=[],touched=new Set(),wipe=false,dirty=false,lastSave=0;
  let query={mode:'live',scale:'hour',at:null},latest=0,mem={},system={},count=0,ram=[],imp=null;
  let historyMinute=null,cachedSteady=[];
  let frames=[],episode=null,quietSince=null,level=0,reason='',fast=false,saveEvent=false;
  function endEpisode(t,interrupted=false){
    if(episode){
      episode.active=false;
      if(interrupted)episode.interrupted=true;
      else episode.ended=t;
      episode=null;dirty=true;saveEvent=true;
    }
    quietSince=null;level=0;reason='';fast=false;
  }
  function track(f,c){
    if(frames.length&&frames.at(-1).end!==f.t){endEpisode(f.t,true);frames=[]}
    frames.push(f);
    while(frames[0].end<=f.end-5*MINUTE)frames.shift();
    const a=loadAssessment(frames,c);
    fast=f.pressure>=2||f.out>=MiB||f.b>=Math.min(5,c.writeRate/4)*1000*f.ms;
    if(!a.level){endEpisode(f.end,true);return}
    if(a.level<level){
      // Hold until the load has actually eased. Do not let one idle sample
      // erase the episode, or one small swap-out prolong it indefinitely.
      const disk=reason==='busy'||reason==='writing'||reason==='writer';
      const memory=reason==='critical'||reason==='pressure'||reason==='thrash';
      const easing=disk?f.b==null||f.b/f.ms/1000<(reason==='writer'?4:c.writeRate*(level===3?.7:.35)):
        memory?f.pressure==null||f.pressure<(reason==='critical'?4:2)||reason==='thrash':
        f.out==null||f.out/f.ms<c.red*MiB/MINUTE*.6;
      if(!easing&&a.level===1&&reason!=='writer'){quietSince=null;return}
      if(!easing&&reason==='writer'&&f.apps.some(([k,b])=>k===episode?.writer&&b>=(level===3?8000:4000)*f.ms)){quietSince=null;return}
      quietSince??=f.t;
      if(f.end-quietSince<(level===3?60000:30000))return;
      if(a.level===1){endEpisode(f.end);level=1;reason='normal';return}
      // Keep the red snapshot during the settling orange phase.
      level=2;reason=a.reason;quietSince=null;return;
    }
    quietSince=null;level=a.level;reason=a.reason;
    if(level<2)return;
    if(episode&&episode.severity>=level){
      if(level<3||episode.reason===reason&&episode.writer===(a.writer||''))return;
      episode.active=false;episode.ended=f.end;episode=null;
    }
    const report=snapshotWindow(tailFrames(frames,a.width));
    const baseline=recentRAM[0],growth=rank(recentRAM.at(-1)?.use||{}).map(([k,n])=>[k,n-baseline?.use[k]])
      .filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).slice(0,3);
    const data={key:'load',t:f.end,reason,writer:a.writer,severity:level,unread:true,active:true,
      report,ram:ram.slice(0,5),growth,span:f.end-(baseline?.t??f.end),observed:f.end,
      pressure:f.pressure,access:f.access,rateLimit:c.writeRate,swapLimit:c.red};
    if(episode){
      s.alerts=s.alerts.filter(x=>x!==episode);
      data.started=episode.started||episode.t;
    }
    episode=data;s.alerts.unshift(data);s.alerts.length=Math.min(100,s.alerts.length);
    dirty=true;saveEvent=true;
    if(level===3&&c.notify&&(!s.notified.load||f.end-s.notified.load>=H)){
      s.notified.load=f.end;
      notes.push(loadName(reason,english)+(a.writer?' · '+a.writer:''));
    }
  }
  function currentLoad(){
    return {level,reason,unread:s.alerts.some(r=>r.key==='load'&&r.unread),text:loadName(reason,english),recovering:quietSince!=null,fast:fast||level>=2};
  }
  function panelData(){
    const history=s.alerts.filter(v=>v.key==='load'||v.key==='swap'&&v.io&&v.io.to>v.io.from);
    const selected=episode?.severity===3?episode:history.find(v=>v.unread&&v.severity===3)||episode||history.find(v=>v.unread)||history[0];
    let prior=null;
    if(selected){
      const r=selected,io=r.io;
      const report=r.report||(io&&{t:io.from,end:io.to,ms:io.to-io.from,b:io.internal,ext:io.other,apps:io.writers||[],out:r.bytes,total:io.total??null,series:[]});
      if(report)prior={t:r.t,reason:r.reason||'',active:!!r.active,unread:!!r.unread,severity:r.severity||0,ended:r.ended||0,
        ram:r.ram||[],growth:r.growth||[],growthSpan:r.span||0,writer:r.writer||'',title:r.key==='load'?loadName(r.reason,english):(english?'Heavy swap-outs':'記憶體換出偏高'),report};
    }
    const recentLoad=snapshotWindow(tailFrames(frames,5*MINUTE));
    if(recentLoad&&frames.length){
      const top=new Set(recentLoad.apps.slice(0,3).map(v=>v[0]));
      const details=new Map();
      for(const sample of samples)if(sample.t>=recentLoad.t){
        for(const part of sample.detail){
          if(!top.has(part.name))continue;
          const key=JSON.stringify([part.name,part.exe,part.rel]);
          const v=details.get(key)||{...part,b:0,hints:[]};
          v.b+=part.b;v.hints=[...new Set([...v.hints,...part.hints])];details.set(key,v);
        }
      }
      recentLoad.detail=[...details.values()].sort((a,b)=>b.b-a.b);
    }
    return {recentLoad,prior};
  }


  function row(h){return s.rows[h]||(s.rows[h]={t:h,b:0,ms:0,apps:[],detail:[]})}
  function touch(h){dirty=true;touched.add(+h)}
  function reset(){endEpisode(latest,true);frames=[];prev=null;changes=[];sizes.clear();active.clear();samples=[];state='baseline';ram=[];mem={};count=0;recentRAM=[]}
  // Log usage crossings separately from the load light. Rolling counters
  // move in minute-sized steps. Rearm after a real decline or a new day.
  function usage(t,key,window,limit){
    const previous=s.high[key],total=window.b;
    const latched=previous&&t>=previous&&(key==='day'?day(previous)===day(t):t-previous<H);
    if(!latched||!limit||total<limit*GB*.9){
      active.delete(key);
      if(previous){delete s.high[key];dirty=true}
    }else{
      if(total>=limit*GB)s.high[key]=t;
      return;
    }
    if(!(limit>0&&total>=limit*GB))return;
    s.high[key]=t;
    const message=key==='day'?'今天內建 SSD 記錄到的寫入量已達 ':'最近一小時，內建 SSD 記錄到的寫入量已達 ';
    alert(t,key,message+(total/GB).toFixed(2)+' GB。',true,{coverage:window.ms});
  }
  function alert(t,key,message,on=true,extra={}){
    if(!on){active.delete(key);return}
    if(active.has(key))return;
    active.add(key);
    // A recovery followed by a new crossing is always recorded. Only the
    // notification is rate limited. The two policies must never share a gate.
    const last=s.notified[key];
    s.alerts.unshift({t,key,message,...extra});s.alerts.length=Math.min(100,s.alerts.length);dirty=true;
    if(s.cfg.notify&&!['hour','day'].includes(key)&&(!Number.isFinite(last)||t<last||t-last>=H)){
      s.notified[key]=t;notes.push(visibleAlert(s.alerts[0],english).message);
    }
  }
  function totals(a){return Object.fromEntries((a||[]).map(d=>[d.id,d.bytes]))}
  function deviceKey(d){
    if(!d.identity||drives.filter(v=>v.identity===d.identity).length!==1)return null;
    return 'drive-'+d.identity;
  }
  function recordWear(d,t){
    const key=deviceKey(d),a=d.health;
    if(!key||!a||!Number.isFinite(a.used)||a.used<0||a.used>255)return;
    const date=day(t),uptime=a.hours??null;
    const set=s.wear[key]||(s.wear[key]=[]);
    const last=set.at(-1);
    if(last&&(t<last.t||a.used<last.used||(a.written!=null&&last.written!=null&&a.written<last.written)||
       (uptime!=null&&last.hours!=null&&uptime<last.hours))){
       set.length=0;delete s.profiles[key];
    }
    if(set.length&&day(last.t)===date&&last.used===a.used)return;
    set.push({t,used:a.used,written:a.written??null,hours:uptime});dirty=true;
  }
  function deviceView(d){
    const {identity,...device}=d,key=deviceKey(d);
    const points=key?s.wear[key]||[]:[],profile=key?s.profiles[key]:null;
    const end=points.at(-1),start=points[0];
    const days=points.length?(end.t-start.t)/86400000:0;
    const perDay=days>=7&&start.written!=null&&end.written>start.written?(end.written-start.written)/days:null;
    const estimates=evidence.forecast(d,points),hardware=evidence.match(d,system);
    const years=estimates.years,tbw=evidence.endurance(d,hardware,estimates,profile?.tbw);
    return {...device,stable:!!key,points,hardware,estimates,tbw,profile:profile||{date:'',tbw:0},years,perDay};
  }
  function measured(a,b){
    const v={b:0,ms:0,start:null,stop:null};
    for(let h=hour(a);h<b;h+=H){
      const r=sliceRow(s.rows[h],Math.max(a,h),Math.min(h+H,b),false);
      if(!r?.ms)continue;
      v.b+=r.b;v.ms+=r.ms;v.start??=r.start||h;v.stop=r.stop||Math.min(h+H,b);
    }
    return v;
  }
  // Use the very same bins as the writer view. Drive counters spanning
  // unobserved gaps remain available independently under Since boot.
  function sampled(end,scale){
    const edges=bounds(end,scale),v={b:0,ms:0,start:null,stop:null,origin:'samples'};
    for(let i=1;i<edges.length;i++){
      const part=measured(edges[i-1],edges[i]);
      if(!part.ms)continue;
      v.b+=part.b;v.ms+=part.ms;v.start??=part.start;v.stop=part.stop;
    }
    v.complete=v.ms>=end-edges[0]-1500&&v.stop===end;
    return v;
  }
  function sample(p){
    const {t}=p,c=s.cfg;
    drives=p.drives||[];mem=p.mem||{};system=p.system||{};latest=t;
    for(const drive of drives)recordWear(drive,t);
    let counters=totals(drives),other=totals(p.other),procs=p.procs||{},elapsed=t-(prev?.t||0);
    const valid=prev&&elapsed>0&&elapsed<=45000&&(!prev.boot||!system.boot||Math.abs(prev.boot-system.boot)<1000);
    const amount=valid?delta(counters,prev.counters):null;
    const ext=valid&&!(p.other||[]).length&&!Object.keys(prev.other).length?0:valid?delta(other,prev.other):null;
    const pages=valid&&Number.isFinite(mem.out)&&mem.out>=prev.out?mem.out-prev.out:null;
    state=!drives.length||drives.some(d=>!Number.isFinite(d.bytes))?'missing':amount===null?'baseline':'ok';
    const use=dict();count=Object.keys(procs).length;
    for(const v of Object.values(procs))if(v[4]>0)add(use,v[0],v[4]);
    ram=rank(use,10);
    if(recentRAM.length&&t-recentRAM.at(-1).t>45000)recentRAM=[];
    recentRAM=recentRAM.filter(v=>v.t<t&&t-v.t<=65000);
    recentRAM.push({t,use});
    if(!valid||prev&&amount===null&&state!=='missing'){endEpisode(latest,true);frames=[]}
    if(!valid||amount===null){samples=[]}
    if(valid){
      const writers=dict(),detail=dict();
      for(const [id,[name,val,exe,rel,,hints,pid]] of Object.entries(procs)){
        const old=prev.procs[id];
        let n=old&&old[0]===name&&old[2]===exe?val-old[1]:0;
        // A new process born after the previous sample has a known zero baseline.
        if(!old&&prev.ticks&&Number(id.split('-')[1])>prev.ticks)n=val;
        if(!(n>0))continue;
        add(writers,name,n);
        const k=JSON.stringify([name,exe||name,rel||'process']);
        const v=detail[k]||(detail[k]={name,exe:exe||name,rel:rel||'process',b:0,hints:[],pid});
        v.b+=n;v.hints=[...new Set(v.hints.concat(hints||[]))];
      }
      const access=p.visibility?{...p.visibility,t,exited:Object.keys(prev.procs).filter(id=>!Object.hasOwn(procs,id)).length}:null;
      const writerRows=Object.entries(writers),detailRows=Object.entries(detail),proc=count>0&&Object.keys(prev.procs).length>0;
      for(let a=prev.t;a<t;){
        const h=hour(a),end=Math.min(t,h+H),f=(end-a)/elapsed,r=row(h);
        recordMinute(r,a,end,elapsed,amount,ext,pages,proc,writerRows,detailRows,prev.t,t,access);
        if(access)r.access=access;
        if(amount!==null){r.start=r.start||a;r.stop=end;r.b+=amount*f;r.ms+=end-a}
        if(ext!==null){r.ext=(r.ext||0)+ext*f;r.ems=(r.ems||0)+end-a}
        if(pages!==null){r.pages=(r.pages||0)+pages*f;r.pms=(r.pms||0)+end-a}
        if(proc)r.procMs=(r.procMs||0)+end-a;
        const app=Object.assign(dict(),Object.fromEntries(r.apps));
        for(const [name,n] of writerRows)add(app,name,n*f);
        r.apps=rank(app);
        if(detailRows.length)r.detail=mergeParts(r.detail,detailRows,f,prev.t,t);
        if(pages>0&&(!r.spike||r.spike.pages<pages))r.spike={pages,from:prev.t,to:t,ram:ram.slice(0,5)};
        touch(h);a=end;
      }
      const unit=p.pageSize;
      const moved=Number.isFinite(unit)&&unit>0;
      track({t:prev.t,end:t,ms:elapsed,b:amount,ext,access,apps:writerRows,
        procMs:proc?elapsed:0,pressure:mem.pressure??null,warningMs:p.warningMs||0,criticalMs:p.criticalMs||0,
        pages,out:moved&&pages!=null?pages*unit:null,input:moved&&Number.isFinite(mem.input)&&mem.input>=prev.input?(mem.input-prev.input)*unit:null},c);
      if(amount!==null){
        samples.push({t:prev.t,end:t,access,b:amount,ems:ext==null?0:elapsed,pms:pages==null?0:elapsed,ms:elapsed,procMs:proc?elapsed:0,apps:rank(writers),detail:Object.values(detail),ext,pages,ram:ram.slice(0,5)});
        samples=samples.filter(v=>v.end>t-600000).slice(-210);
        usage(t,'hour',sampled(t,'one'),c.hour);
        usage(t,'day',liveDay(t),c.day);
      }
    }
    for(const d of drives){
      const a=d.health;if(!a)continue;
      alert(t,'temp'+d.id,d.name+' 溫度達 '+a.temp+' °C。',c.temp>0&&a.temp>=c.temp);
      alert(t,'wear'+d.id,d.name+' 耗損達 '+a.used+'%。',c.wear>0&&a.used>=c.wear);
      alert(t,'warn'+d.id,d.name+' 回報 SMART 重大警告，請先備份重要檔案。',a.warning>0);
    }
    prev={t,counters,other,procs,out:mem.out,input:mem.input,ticks:p.ticks,boot:system.boot};
  }
  function liveDay(t){
    const r={b:0,ms:0,start:null,stop:null};
    let complete=true;
    for(let h=day(t);h<=t;h+=H){
      const x=s.rows[h];if(!x?.ms)continue;
      r.b+=x.b;r.ms+=x.ms;
      if(!x.start||!x.stop)complete=false;
      if(r.start===null)r.start=x.start||null;
      r.stop=x.stop||null;
    }
    if(!complete)r.start=r.stop=null;
    r.gaps=!!(r.start&&r.stop-r.start>r.ms+1500);
    return r;
  }
  function files(p){
    const {t}=p,c=s.cfg;let grew=0,changed=false;
    for(const [path,n,born] of p.files){
      const old=sizes.get(path);
      if(n<0){sizes.delete(path);continue}
      if(old!==undefined||born>=p.since)grew+=Math.max(0,n-(old||0));
      sizes.delete(path);sizes.set(path,n);if(sizes.size>10000)sizes.delete(sizes.keys().next().value);
      if(c.big>0&&n>=c.big*GB&&(old===undefined||old<c.big*GB)){
        if(s.big.some(f=>f.path===path&&f.bytes===n&&f.born===born))continue;
        s.big=[{t,path,bytes:n,born},...s.big.filter(f=>f.path!==path)].slice(0,50);
        alert(t,'file','監看資料夾出現 '+(n/GB).toFixed(2)+' GB 的檔案。');active.delete('file');dirty=changed=true;
      }
    }
    changes=changes.filter(x=>x[0]>t-H);if(grew)changes.push([t,grew]);
    const sum=changes.reduce((n,r)=>n+r[1],0);
    alert(t,'growth','最近一小時，監看資料夾的檔案共增加約 '+(sum/GB).toFixed(2)+' GB。',c.growth>0&&sum>=c.growth*GB);
    if(p.dropped){dirty=true;s.dropped=t}
    return changed||p.dropped||notes.length;
  }
  // Match a system interval only if the app observed that entire interval.
  // A system reading is independent evidence, never an extra SSD delta.
  function kernelIntervals(a,b){
    const spans=[],events=[];
    for(let h=hour(Math.max(a,b-25*H));h<b;h+=H){
      const row=s.rows[h];if(!row)continue;
      for(const m of row.minutes||[]){
        if(m.ms<=0||m.ms!==m.stop-m.start||m.stop<=a||m.start>=b)continue;
        const start=Math.max(a,m.start),end=Math.min(b,m.stop),last=spans.at(-1);
        if(last&&last.end===start)last.end=end;else spans.push({start,end});
      }
      for(const [key,n,start,end] of row.sys?.tail||[]){
        if(key==='com.apple.kernel_task'&&start>=a&&end<=b&&end>start)events.push({start,end,n});
      }
    }
    const hits=events.filter(x=>spans.some(v=>v.start<=x.start&&x.end<=v.end)).sort((a,b)=>a.start-b.start);
    if(!hits.length)return null;
    let ms=0,end=0,bytes=0;
    for(const e of hits){bytes+=e.n;ms+=Math.max(0,e.end-Math.max(e.start,end));end=Math.max(end,e.end)}
    return {start:hits[0].start,end,ms,bytes,count:hits.length};
  }
  function summarize(t,mode,scale,at,custom){
    const sys=mode==='power',edges=bounds(t,scale);
    if(scale==='date'&&Number.isFinite(custom)&&custom>0&&custom<=t){
      edges.length=0;const a=day(custom),b=shift(a,1);
      for(let start=a;start<=b;start+=H)edges.push(start);
    }
    const bars=edges.slice(0,-1).map((a,i)=>({t:a,end:Math.max(a,Math.min(t,edges[i+1])),b:0,ms:0,available:false}));
    let first=Infinity,last=0,access=null,pms=0,ext=0,ems=0,pages=0,hasPages=false,peak=null,known=0,kernel=0,procMs=0;
    const sums=dict(),details=new Map();
    const selected=at!=null&&bars.some(x=>x.t===at)?at:null;
    for(const bar of bars)for(let h=hour(bar.t);h<bar.end;h+=H){
      const original=s.rows[h];
      if(!original)continue;
      const r=sys?original:sliceRow(original,Math.max(h,bar.t),Math.min(h+H,bar.end));
      if(!r||(sys?!r.sys:!r.ms&&!r.procMs&&!r.pms&&!r.pages&&!r.apps?.length))continue;
      const take=selected===null||bar.t===selected;
      const x=sys?systemSlice(r.sys,h,bar.t,bar.end,['hour','one'].includes(scale)?edges[0]:-Infinity):r;
      if(!x)continue;
      const list=sys?Object.entries(x.apps):r.apps;
      const b=sys?list.reduce((v,[k,n])=>v+(k==='com.apple.kernel_task'?0:n[0]),0):r.b;
      if(sys||r.ms){bar.available=true;bar.b+=b;bar.ms+=sys?0:r.ms}
      if(x.pages!=null){bar.pages=(bar.pages||0)+x.pages}
      if(sys&&x.peakOut>0&&(!bar.swapPeak||bar.swapPeak.pages<x.peakOut))bar.swapPeak={pages:x.peakOut,from:x.from,to:x.to};
      if(!bar.sources)bar.sources=dict();
      for(const [key,value] of list)add(bar.sources,key,sys?value[0]:value);
      bar.procMs=(bar.procMs||0)+(r.procMs||0);
      bar.first=Math.min(bar.first??Infinity,sys?x.start:r.start||h);
      bar.last=Math.max(bar.last??0,sys?x.end:r.stop||Math.min(t,h+H));
      if(!take)continue;
      if(!sys){pms+=r.pms||0;if(r.access&&(!access||r.access.t>access.t))access=r.access}
      first=Math.min(first,sys?x.start:r.start||h);last=Math.max(last,sys?x.end:r.stop||Math.min(t,h+H));
      if(x.pages!=null){hasPages=true;pages+=x.pages}
      if(sys){
        if(x.peakOut>0&&(!peak||x.peakOut>peak.pages))peak={pages:x.peakOut,from:x.from,to:x.to,ram:x.memory};
        kernel+=x.apps['com.apple.kernel_task']?.[0]||0;
      }else{
        ext+=r.ext||0;ems+=r.ems||0;procMs+=r.procMs||0;
        if(r.spike&&(!peak||r.spike.pages>peak.pages))peak=r.spike;
      }
      for(const [k,n] of list){
        if(sys&&k==='com.apple.kernel_task')continue;
        const bytes=sys?n[0]:n;add(sums,k,bytes);known+=bytes;
      }
      const parts=sys?list.map(([name,[b,peak,from,to]])=>({name,exe:name,b,peak,from,to,rel:'system',hints:[]})):r.detail||[];
      for(const v of parts){
        const k=JSON.stringify([v.name,v.exe,v.rel]),old=details.get(k);
        if(!old)details.set(k,{...v});else{
          const total=old.b+v.b,hints=[...new Set(old.hints.concat(v.hints))];
          if(v.peak>old.peak)Object.assign(old,v);
          old.b=total;old.hints=hints;
        }
      }
    }
    const set=bars.filter(r=>r.available&&(selected===null||r.t===selected));
    const chosen=selected==null?null:bars.find(v=>v.t===selected);
    const from=chosen?.t??edges[0],to=chosen?.end??Math.min(t,edges.at(-1));
    const overlap=sys||to-from>24*H?null:kernelIntervals(from,to);
    return {mode,scale,at:selected,bars,access,pms,from,to,overlap,first:Number.isFinite(first)?first:null,last,known,kernel,ext:ems?ext:null,ems,procMs,
      pages:hasPages?Math.round(pages):null,peak,apps:rank(sums),parts:[...details.values()].sort((a,b)=>b.b-a.b),
      b:set.length?set.reduce((n,r)=>n+r.b,0):null,ms:set.reduce((n,r)=>n+r.ms,0)};
  }
  // Keep the disk graph separate from all-drive writer statistics. Missing
  // samples stay null, including the time before the app was first launched.
  function calendar(t,scale,system){
    const edges=bounds(t,scale);
    return edges.slice(0,-1).map((a,i)=>{
      const end=Math.min(t,edges[i+1]),v={t:a,end,ms:0,b:0,available:false,pages:null};
      for(let h=hour(a);h<end;h+=H){
        const r=system?systemSlice(s.rows[h]?.sys,h,a,end,scale==='hour'?edges[0]:-Infinity):s.rows[h];if(!r)continue;
        if(!system&&r.ms){v.ms+=r.ms;v.b+=r.b;v.available=true}
        if(r.pages!=null)v.pages=(v.pages||0)+r.pages;
      }
      return v;
    });
  }
  let weekly=null,weeklyDay=0,prunedHour=null,rangeStart=null;
  function weeklyHistory(t){
    // Imported records change only on a sync or a date boundary. Do not merge
    // every program group for an entire week on each foreground refresh.
    if(!weekly||weeklyDay!==day(t)){
      const hist=summarize(t,'power','seven',null);
      weekly={total:hist.known,bars:hist.bars.map(({t,end,pages})=>({t,end,pages})),apps:hist.apps.slice(0,5),first:hist.first,last:hist.last,kernel:hist.kernel,peak:hist.peak};
      weeklyDay=day(t);
    }
    return {...weekly,bars:weekly.bars.map((r,i)=>i===weekly.bars.length-1?{...r,end:t}:r)};
  }
  function quick(t){
    return {...panelData(),t,latest,state,enabled:s.enabled,system,mem,drives:drives.map(({identity,...d})=>d),
      lastHour:sampled(latest||t,'one'),recent:samples.map(({t,end,b,ms})=>({t,end,b,ms})),last:samples.at(-1)||null};
  }
  function view(t,light=false,panel=false){
    if(Math.floor(t/MINUTE)!==historyMinute){
      historyMinute=Math.floor(t/MINUTE);cachedSteady=steadyHistory(s.rows,t);
    }
    const cursor=latest&&t>=latest&&t-latest<45000?latest:t;
    const asOf=query.mode==='power'?t:cursor;
    const leading=query.scale==='hour'?24*H:query.scale==='one'?H:0;
    const selected=query.leading&&leading&&asOf-leading<query.limit?asOf-leading:query.at;
    const range=light?{}:summarize(asOf,query.mode,query.scale,selected,query.custom);
    if(!light)rangeStart=range.bars[0]?.t;
    range.requestId=query.requestId||0;
    const today=liveDay(t),hist=weeklyHistory(t);
    const recentWriters=dict();
    let writerStart=null,writerEnd=null,writerMs=0,driveMs=0,externalMs=0,driveBytes=0,externalBytes=0;
    for(let h=shift(day(t),-6);h<=t;h+=H){
      const r=s.rows[h];
      if(!r)continue;
      driveMs+=r.ms||0;externalMs+=r.ems||0;driveBytes+=r.b||0;externalBytes+=r.ext||0;
      if(!r.procMs)continue;
      writerStart??=r.start||h;writerEnd=r.stop||Math.min(t,h+H);writerMs+=r.procMs;
      for(const [k,b] of r.apps)add(recentWriters,k,b);
    }
    const appWeek={first:writerStart,last:writerEnd,ms:driveMs,procMs:writerMs,ems:externalMs,b:driveBytes,ext:externalBytes,total:Object.values(recentWriters).reduce((a,b)=>a+b,0),apps:rank(recentWriters,5)};
    const full=[];
    for(let i=1;i<=14;i++){const a=shift(day(t),-i),end=shift(a,1),d=liveDay(end-1);if(d.ms>=(end-a)*.95)full.push({t:a,b:d.b})}
    const daily=full.length>=3?full.reduce((a,r)=>a+r.b,0)/full.length:null;
    return {...(panel?panelData():{}),steady:cachedSteady,t,latest,state,enabled:s.enabled,cfg:s.cfg,folder:s.folder,dropped:s.dropped,drives:drives.map(deviceView),ram,mem,system,count,today,appWeek,lastHour:sampled(latest||t,'one'),lastDay:sampled(latest||t,'hour'),range,daily,completeDays:full.length,daysInAverage:full.map(r=>r.t),
      diskDays:calendar(t,'seven',false),systemHours:calendar(t,'hour',true),
      recent:samples.map(({t,end,b,ms,pages})=>({t,end,b,ms,pages})),last:samples.at(-1)||null,
      hist,imp,big:s.big,alerts:s.alerts.map(v=>visibleAlert(v,english))};
  }
  return function dispatch(p){
    const {type,t}=p;saveEvent=false;notes=[];english=!!p.english;
    const priorAlert=s?.alerts?.[0];
    if(['import','load','clear','config'].includes(type)){weekly=null;historyMinute=null}
    if(type==='eventSnapshot'){
      const record=s.alerts.find(r=>r.key==='load'&&r.t===p.at);
      return {snapshot:record?.report||null};
    }
    if(type==='snapshot')return {snapshot:samples.find(x=>x.t===p.at)||null};
    if(type==='load'){
      s={enabled:true,notified:{},wear:{},profiles:{},rows:{},alerts:[],big:[],folder:'',dropped:0,...p.state};
      if(typeof s.enabled!=='boolean'||typeof s.folder!=='string'||!s.rows||Array.isArray(s.rows)||typeof s.rows!=='object'||!Array.isArray(s.big)||!Array.isArray(s.alerts))throw Error('Invalid history');
      for(const [k,r]of Object.entries(s.rows)){
        if(+k!==r.t||!Number.isFinite(r.b)||r.b<0||!Number.isFinite(r.ms)||!Array.isArray(r.apps)||r.apps.some(a=>!Array.isArray(a)||typeof a[0]!=='string'||!Number.isFinite(a[1])))throw Error('Invalid sample');
        if(!s.version)touch(k);
      }
      if(!s.notified||typeof s.notified!=='object')s.notified={};
      if(!s.high||typeof s.high!=='object')s.high={};
      s.cfg=settings(s.cfg);reset();lastSave=t;
    }
    if(type==='ack'){if(p.ok){touched.clear();wipe=false;dirty=false;lastSave=t}return {}}
    if(type==='reviewed'){
      const hit=s.alerts.find(v=>v.key==='load'&&v.t===p.at);
      if(hit&&hit.unread){hit.unread=false;dirty=true;saveEvent=true}
    }
    if(type==='toggle'){s.enabled=!s.enabled;reset()}
    if(type==='break'){reset()}
    if(type==='clear'){delete s.counter;s.notified={};s.high={};s.rows={};s.wear={};s.alerts=[];s.big=[];s.dropped=0;s.cfg.imports=false;touched.clear();wipe=true;imp=null;reset()}
    if(type==='config'){
      const next=settings({...s.cfg,...p.cfg});
      for(const key of active)if(['day','hour','temp','wear','growth'].some(name=>key.startsWith(name)&&s.cfg[name]!==next[name]))active.delete(key);
      for(const k of ['day','hour'])if(s.cfg[k]!==next[k])delete s.high[k];
      s.cfg=next;
      if(!s.cfg.hints)for(const x of samples)for(const part of x.detail)part.hints=[];
    }
    if(type==='query'&&['power','live'].includes(p.mode)&&['one','hour','day','week','month','seven','date'].includes(p.scale)){
      const previousStart=rangeStart;
      const leading=p.at!=null&&p.at===previousStart&&query.mode===p.mode&&query.scale===p.scale&&['hour','one'].includes(p.scale);
      const step=p.scale==='one'?300000:H;
      query={requestId:p.requestId||0,mode:p.mode,scale:p.scale,at:p.at??null,custom:p.custom,leading,
        limit:leading?hour(p.at)+(1+Math.floor((p.at-hour(p.at))/step))*step:null};
    }
    if(type==='import'&&s.cfg.imports){
      imp={last:p.last,oldest:p.oldest,errors:p.errors,t:t};
      for(const [key,x] of Object.entries(p.rows)){
        const h=+key,r=row(h);
        if(r.sys&&(r.sys.start<x.start||r.sys.end>x.end||r.sys.start===x.start&&r.sys.end===x.end&&Object.keys(r.sys.apps).length===Object.keys(x.apps).length&&(!x.tail||x.tail.length===r.sys.tail?.length)&&r.sys.pages===x.pages))continue;
        r.sys=x;touch(h);
      }
    }
    if(type==='profile'){
      const drive=drives.find(d=>d.id===p.id),key=drive&&deviceKey(drive);
      if(!key||typeof p.date!=='string'||!Number.isFinite(p.tbw)||p.tbw<0||p.tbw>100000)return {skip:true};
      if(p.date){
        const when=new Date(p.date+'T00:00:00');
        if(!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(+when)||when.getFullYear()<1980||+when>t||when.getDate()!==+p.date.slice(-2))return {skip:true};
      }
      s.profiles[key]={date:p.date,tbw:p.tbw};dirty=true;
    }
    if(type==='folder'){s.folder=p.path;s.dropped=0;changes=[];sizes.clear();active.delete('growth')}
    if(type==='files'&&(!s.enabled||!s.folder||!files(p)&&s.alerts[0]===priorAlert))return {skip:true};
    if(type==='sample'&&s.enabled)sample(p);
    if(type==='quit')endEpisode(t,true);
    if(type==='load'){
      for(const a of s.alerts)if(a.active&&(a.key==='load'||a.key==='swap')){
        a.active=false;a.interrupted=true;dirty=true;saveEvent=true;
      }
    }
    const cutoff=shift(day(t),1-s.cfg.days);
    for(const key of Object.keys(s.wear)){
      const rows=s.wear[key];while(rows.length&&rows[0].t<cutoff){rows.shift();dirty=true}
      if(!rows.length)delete s.wear[key];
    }
    if(s.dropped<cutoff)s.dropped=0;
    if(type!=='query'&&type!=='files'&&(type!=='sample'||hour(t)!==prunedHour)){
      prunedHour=hour(t);
      for(const key in s.rows){
        if(+key<cutoff){delete s.rows[key];touched.delete(+key);dirty=true;continue}
        const r=s.rows[key];
        if(r.minutes&&+key+2*H<=t&&r.minutes.some(m=>m.detail)){
          for(const m of r.minutes)delete m.detail;
          touch(key);
        }
        if(+key+H<=t-24*H&&(r.minutes||r.marks||r.sys?.tail||r.sys?.swapTail)){
          if(r.sys){delete r.sys.tail;delete r.sys.swapTail}
           delete r.minutes;delete r.marks;delete r.boot;delete r.drivers;touch(key);
        }
      }
      for(const key of ['big','alerts'])s[key]=s[key].filter(r=>r.t>=cutoff);
    }
    const result={load:currentLoad(),enabled:s.enabled,folder:s.folder,cfg:s.cfg,notice:s.cfg.notify&&notes.length?notes.join(' '):null};
    if((!p.hidden||type==='load')&&type!=='quit')result.view=p.compact?quick(t):view(t,p.light&&type!=='query',p.panel);
    if(['config','profile','toggle','clear','folder','quit','break'].includes(type)||s.alerts[0]!==priorAlert||saveEvent||dirty&&(type==='import'||t-lastSave>=1800000||t<lastSave)){
      const {rows,...meta}=s;meta.version=2;
      result.save={meta,clear:wipe,cutoff,rows:Object.fromEntries([...touched].filter(h=>rows[h]).map(h=>[h,rows[h]]))};
    }
    return result;
  };
}
var monitorEvent=createMonitor();
if(typeof module!=='undefined')module.exports={steadyHistory,loadAssessment,activityWindow,tailFrames,createMonitor,hour,day,week,delta,settings,alertText};
