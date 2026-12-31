'use strict';
const H=3600000,GB=1e9;
const defaults={hour:10,day:60,temp:70,wear:90,big:2,growth:2,tbw:0,days:200,red:384,notify:false,background:true,imports:true,hints:true};
function settings(o={}){
  const out={...defaults};
  for(const k of Object.keys(out)){
    const n=o?.[k];
    if(typeof out[k]==='boolean'){if(typeof n==='boolean')out[k]=n;continue}
    if(!Number.isFinite(n)||n<0||n>({temp:120,wear:100,days:365,red:8192}[k]||100000))continue;
    if((k==='red'||k==='days')&&(!Number.isInteger(n)||n<1))continue;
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
    case 'hour':return Array.from({length:25},(_,i)=>hour(t)+(i-23)*H);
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
   .replace(/^最近一小時，內建 SSD 記錄到的寫入量已達 (.+) GB。$/,'Internal SSD writes in the last hour reached $1 GB.')
   .replace(/^今天內建 SSD 記錄到的寫入量已達 (.+) GB。$/,'Internal SSD writes today reached $1 GB.')
   .replace(/^記憶體大量換出，最近 (.+) 秒已換出 (.+) MiB。$/,'Heavy swap activity. $2 MiB swapped out in $1 seconds.')
   .replace(/^監看資料夾出現 (.+) GB 的檔案。$/,'A $1 GB file appeared in the watched folder.')
   .replace(/^最近一小時，監看資料夾的檔案共增加約 (.+) GB。$/,'Files in the watched folder grew by about $1 GB in the last hour.')
   .replace(/ 溫度達 (.+) °C。$/,' reached $1 °C.')
   .replace(/ 耗損達 (.+)%。$/,' reached $1% wear.')
   .replace(/ 回報硬體警告，請先備份重要檔案。$/,' reported a hardware warning. Back up important files.')
   .replace(/^最近一小時寫入 (.+) GB$/,'Last hour: $1 GB written')
   .replace(/^今天已寫入 (.+) GB$/,'Today: $1 GB written')
   .replace(/^監看資料夾出現大檔案，大小為 (.+) GB。$/,'Large file in the watched folder ($1 GB).')
   .replace(/^監看資料夾一小時內新增約 (.+) GB。$/,'Files grew by about $1 GB in one hour.')
   .replace(/ 回報 NVMe 警告，請先備份重要檔案。$/,' reported an NVMe warning. Back up important files.')
   .replace(/ 溫度達 (.+) °C$/,' reached $1 °C.').replace(/ 耗損達 (.+)%$/,' reached $1% wear.');
}
function createMonitor(){
  let english=false;
  let recentRAM=[],s,prev,drives=[],state='baseline',changes=[],sizes=new Map(),active=new Set(),notes=[],recent=[],samples=[],touched=new Set(),wipe=false,dirty=false,lastSave=0;
  let query={mode:'live',scale:'hour',at:null},latest=0,mem={},system={},count=0,ram=[],imp=null;
  function row(h){return s.rows[h]||(s.rows[h]={t:h,b:0,ms:0,apps:[],detail:[]})}
  function touch(h){dirty=true;touched.add(+h)}
  function reset(){prev=null;recent=[];changes=[];sizes.clear();active.clear();samples=[];state='baseline';ram=[];mem={};count=0;recentRAM=[]}
  function alert(t,key,message,on=true){
    if(!on){active.delete(key);return}
    if(active.has(key))return;
    active.add(key);
    const last=s.alerts.find(r=>r.key===key);
    if(last&&t>=last.t&&t-last.t<H)return;
    s.alerts.unshift({t,key,message});s.alerts.length=Math.min(100,s.alerts.length);notes.push(message);dirty=true;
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
    // Require multiple observations and two percentage point changes. Avoid
    // extrapolating the initial factory snapshot or stale plateaus.
    let years=null;
    if(d.health&&new Set(points.map(p=>day(p.t))).size>=10&&days>=30&&end.used<100&&end.used-start.used>=2){
       years=(100-end.used)*days/(end.used-start.used)/365.2425;
    }
    return {...device,stable:!!key,points,profile:profile||{date:'',tbw:0},years,perDay};
  }
  function sample(p){
    const {t}=p,c=s.cfg;
    drives=p.drives||[];mem=p.mem||{};system=p.system||{};latest=t;
    for(const drive of drives)recordWear(drive,t);
    let counters=totals(drives),other=totals(p.other),procs=p.procs||{},elapsed=t-(prev?.t||0);
    const valid=prev&&elapsed>0&&elapsed<=45000;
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
    if(p.capture){
      const base=recentRAM[0],growth=rank(use).map(([k,n])=>[k,n-base.use[k]]).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]);
      const hit=s.alerts.find(v=>v.key==='swap'&&t-v.t>=0&&t-v.t<20000&&!v.ram);
      if(hit){hit.ram=ram.slice(0,5);hit.growth=growth.slice(0,3);hit.span=t-base.t;hit.observed=t;dirty=true}
    }
    if(!valid||amount===null){recent=[];samples=[]}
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
      for(let a=prev.t;a<t;){
        const h=hour(a),end=Math.min(t,h+H),f=(end-a)/elapsed,r=row(h);
        if(amount!==null){r.start=r.start||a;r.stop=end;r.b+=amount*f;r.ms+=end-a}
        if(ext!==null){r.ext=(r.ext||0)+ext*f;r.ems=(r.ems||0)+end-a}
        if(pages!==null){r.pages=(r.pages||0)+pages*f;r.pms=(r.pms||0)+end-a}
        if(count&&Object.keys(prev.procs).length)r.procMs=(r.procMs||0)+end-a;
        const app=Object.assign(dict(),Object.fromEntries(r.apps));
        for(const [name,n] of Object.entries(writers))add(app,name,n*f);
        r.apps=rank(app);
        const all=new Map((r.detail||[]).map(v=>[JSON.stringify([v.name,v.exe,v.rel]),v]));
        for(const [k,v] of Object.entries(detail)){
          const x=all.get(k)||{...v,b:0,peak:0};
          x.b+=v.b*f;
          if(v.b>x.peak){x.peak=v.b;x.from=prev.t;x.to=t;x.pid=v.pid}
          x.hints=[...new Set([...x.hints,...v.hints])];all.set(k,x);
        }
        r.detail=[...all.values()].sort((a,b)=>b.b-a.b).slice(0,150);
        if(pages>0&&(!r.spike||r.spike.pages<pages))r.spike={pages,from:prev.t,to:t,ram:ram.slice(0,5)};
        touch(h);a=end;
      }
      if(amount!==null){
        recent.push([t,amount]);recent=recent.filter(([at])=>at>t-H);
        samples.push({t:prev.t,end:t,b:amount,ms:elapsed,apps:rank(writers),detail:Object.values(detail),ext,pages,ram:ram.slice(0,5)});
        samples=samples.filter(v=>v.end>t-600000).slice(-60);
        const total=recent.reduce((n,r)=>n+r[1],0);
        alert(t,'hour','最近一小時，內建 SSD 記錄到的寫入量已達 '+(total/GB).toFixed(2)+' GB。',c.hour>0&&total>=c.hour*GB);
        const today=liveDay(t).b;
        alert(t,'day','今天內建 SSD 記錄到的寫入量已達 '+(today/GB).toFixed(2)+' GB。',c.day>0&&today>=c.day*GB);
      }
    }
    for(const d of drives){
      const a=d.health;if(!a)continue;
      alert(t,'temp'+d.id,d.name+' 溫度達 '+a.temp+' °C。',c.temp>0&&a.temp>=c.temp);
      alert(t,'wear'+d.id,d.name+' 耗損達 '+a.used+'%。',c.wear>0&&a.used>=c.wear);
      alert(t,'warn'+d.id,d.name+' 回報硬體警告，請先備份重要檔案。',a.warning>0);
    }
    prev={t,counters,other,procs,out:mem.out,ticks:p.ticks};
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
  function summarize(t,mode,scale,at,custom){
    const sys=mode==='power',edges=bounds(t,scale);
    if(scale==='date'&&Number.isFinite(custom)&&custom>0&&custom<=t){
      edges.length=0;const a=day(custom),b=shift(a,1);
      for(let start=a;start<=b;start+=H)edges.push(start);
    }
    const bars=edges.slice(0,-1).map((a,i)=>({t:a,end:Math.max(a,Math.min(t,edges[i+1])),b:0,ms:0,available:false}));
    let first=Infinity,last=0,ext=0,ems=0,pages=0,hasPages=false,peak=null,known=0,kernel=0,procMs=0;
    const sums=dict(),details=new Map();
    const selected=at!=null&&bars.some(x=>x.t===at)?at:null;
    for(let h=edges[0],i=0;h<=t&&h<edges[edges.length-1];h+=H){
      while(i<bars.length&&h>=edges[i+1])i++;
      const r=s.rows[h],bar=bars[i];
      if(!r||!bar||(sys?!r.sys:!r.ms&&!r.procMs&&!r.pms))continue;
      const take=selected===null||bar.t===selected;
      const x=sys?r.sys:r;
      const list=sys?Object.entries(x.apps):r.apps;
      const b=sys?list.reduce((v,[k,n])=>v+(k==='com.apple.kernel_task'?0:n[0]),0):r.b;
      if(sys||r.ms){bar.available=true;bar.b+=b;bar.ms+=sys?0:r.ms}
      if(x.pages!=null){bar.pages=(bar.pages||0)+x.pages}
      if(!bar.sources)bar.sources=dict();
      for(const [key,value] of list)add(bar.sources,key,sys?value[0]:value);
      if(!take)continue;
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
    return {mode,scale,at:selected,bars,first:Number.isFinite(first)?first:null,last,known,kernel,ext:ems?ext:null,ems,procMs,
      pages:hasPages?Math.round(pages):null,peak,apps:rank(sums),parts:[...details.values()].sort((a,b)=>b.b-a.b),
      b:set.length?set.reduce((n,r)=>n+r.b,0):null,ms:set.reduce((n,r)=>n+r.ms,0)};
  }
  // Keep the disk graph separate from all-drive writer statistics. Missing
  // samples stay null, including the time before the app was first launched.
  function calendar(t,scale,system){
    const edges=bounds(t,scale);
    return edges.slice(0,-1).map((a,i)=>{
      const end=Math.min(t,edges[i+1]),v={t:a,end,ms:0,b:0,available:false,pages:null};
      for(let h=a;h<end;h+=H){
        const r=system?s.rows[h]?.sys:s.rows[h];if(!r)continue;
        if(!system&&r.ms){v.ms+=r.ms;v.b+=r.b;v.available=true}
        if(r.pages!=null)v.pages=(v.pages||0)+r.pages;
      }
      return v;
    });
  }
  function view(t){
    const range=summarize(t,query.mode,query.scale,query.at,query.custom);
    range.requestId=query.requestId||0;
    const today=liveDay(t),hist=query.mode==='power'&&query.scale==='seven'&&query.at==null?range:summarize(t,'power','seven',null);
    const full=[];
    for(let i=1;i<=14;i++){const a=shift(day(t),-i),end=shift(a,1),d=liveDay(end-1);if(d.ms>=(end-a)*.95)full.push(d.b)}
    const daily=full.length>=3?full.reduce((a,b)=>a+b)/full.length:null;
    return {t,latest,state,enabled:s.enabled,cfg:s.cfg,folder:s.folder,dropped:s.dropped,drives:drives.map(deviceView),ram,mem,system,count,today,range,daily,completeDays:full.length,
      diskDays:calendar(t,'seven',false),systemHours:calendar(t,'hour',true),
      recent:samples.map(({t,end,b,ms,pages})=>({t,end,b,ms,pages})),last:samples.at(-1)||null,
      hist:{total:hist.known,bars:hist.bars.map(({t,end,pages})=>({t,end,pages})),apps:hist.apps.slice(0,5),first:hist.first,last:hist.last,kernel:hist.kernel,peak:hist.peak},imp,big:s.big,alerts:english?s.alerts.map(v=>({...v,message:alertText(v.message,true)})):s.alerts};
  }
  return function dispatch(p){
    const {type,t}=p;notes=[];english=!!p.english;
    if(type==='snapshot')return {snapshot:samples.find(x=>x.t===p.at)||null};
    if(type==='load'){
      s={enabled:true,wear:{},profiles:{},rows:{},alerts:[],big:[],folder:'',dropped:0,...p.state};
      if(typeof s.enabled!=='boolean'||typeof s.folder!=='string'||!s.rows||Array.isArray(s.rows)||typeof s.rows!=='object'||!Array.isArray(s.big)||!Array.isArray(s.alerts))throw Error('Invalid history');
      for(const [k,r]of Object.entries(s.rows)){
        if(+k!==r.t||!Number.isFinite(r.b)||r.b<0||!Number.isFinite(r.ms)||!Array.isArray(r.apps)||r.apps.some(a=>!Array.isArray(a)||typeof a[0]!=='string'||!Number.isFinite(a[1])))throw Error('Invalid sample');
        if(!s.version)touch(k);
      }
      s.cfg=settings(s.cfg);reset();lastSave=t;
    }
    if(type==='ack'){if(p.ok){touched.clear();wipe=false;dirty=false;lastSave=t}return {}}
    if(type==='toggle'){s.enabled=!s.enabled;reset()}
    if(type==='break'){reset()}
    if(type==='clear'){s.rows={};s.wear={};s.alerts=[];s.big=[];s.dropped=0;s.cfg.imports=false;touched.clear();wipe=true;imp=null;reset()}
    if(type==='config'){
      s.cfg=settings({...s.cfg,...p.cfg});active.clear();
      if(!s.cfg.hints)for(const x of samples)for(const part of x.detail)part.hints=[];
    }
    if(type==='query'&&['power','live'].includes(p.mode)&&['hour','day','week','month','seven','date'].includes(p.scale))query={requestId:p.requestId||0,mode:p.mode,scale:p.scale,at:p.at??null,custom:p.custom};
    if(type==='import'&&s.cfg.imports){
      imp={last:p.last,oldest:p.oldest,errors:p.errors,t:t};
      for(const [key,x] of Object.entries(p.rows)){
        const h=+key,r=row(h);
        if(r.sys&&(r.sys.start<x.start||r.sys.end>x.end||r.sys.start===x.start&&r.sys.end===x.end&&Object.keys(r.sys.apps).length===Object.keys(x.apps).length))continue;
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
    if(type==='files'&&(!s.enabled||!s.folder||!files(p)))return {skip:true};
    if(type==='sample'&&s.enabled)sample(p);
    if(type==='red'&&s.enabled)alert(t,'swap','記憶體大量換出，最近 '+p.seconds+' 秒已換出 '+p.mib+' MiB。');
    if(type==='green')active.delete('swap');
    const cutoff=shift(day(t),1-s.cfg.days);
    for(const key of Object.keys(s.wear)){
      const rows=s.wear[key];while(rows.length&&rows[0].t<cutoff){rows.shift();dirty=true}
      if(!rows.length)delete s.wear[key];
    }
    if(s.dropped<cutoff)s.dropped=0;
    if(type!=='query'&&type!=='files'){
      for(const key in s.rows)if(+key<cutoff){delete s.rows[key];touched.delete(+key);dirty=true}
      for(const key of ['big','alerts'])s[key]=s[key].filter(r=>r.t>=cutoff);
    }
    const result={enabled:s.enabled,folder:s.folder,cfg:s.cfg,notice:s.cfg.notify&&notes.length?notes.map(n=>alertText(n,english)).join(' '):null};
    if((!p.hidden||type==='load')&&type!=='quit')result.view=view(t);
    if(['config','profile','toggle','clear','folder','quit','break'].includes(type)||notes.length||p.capture||dirty&&(type==='import'||t-lastSave>=1800000||t<lastSave)){
      const {rows,...meta}=s;meta.version=2;
      result.save={meta,clear:wipe,cutoff,rows:Object.fromEntries([...touched].filter(h=>rows[h]).map(h=>[h,rows[h]]))};
    }
    return result;
  };
}
var monitorEvent=createMonitor();
if(typeof module!=='undefined')module.exports={createMonitor,hour,day,week,delta,settings,alertText};
