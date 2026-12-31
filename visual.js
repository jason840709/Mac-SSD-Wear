'use strict';
// All artwork is drawn from actual values. Ring domains and plot units are explicit.
const artwork=new Map(),iconTime=new Map(),queueIcons=new Set();
let iconFrame=0;
const glyphs={
 drive:'M3 16 5 6q.3-2 2-2h10q1.7 0 2 2l2 10M3 15h18v5H3zM7 10h3l2-3 2 5 2-2h1M16 17.5h2',
 clock:'M21 12A9 9 0 1 1 3 12a9 9 0 0 1 18 0M12 7v5l3 2',
 boot:'M12 2v9M7 5a9 9 0 1 0 10 0',
 life:'M2 12h5l3-8 4 16 3-8h5',
 temp:'M10 13V5a2.5 2.5 0 1 1 5 0v8a5 5 0 1 1-5 0M12.5 9v8M18 6h2m-2 4h2',
 memory:'M3 6h18v11H3zM7 9v5m5-5v5m5-5v5M6 18v2m4-2v2m4-2v2m4-2v2',
 chip:'M6 5h12v14H6zM10 9h4v6h-4zM3 8h3M3 12h3M3 16h3M18 8h3m-3 4h3m-3 4h3M9 2v3m6-3v3M9 19v3m6-3v3',
 info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5m0-9v.4',
 app:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4zM7 9h10M9 13v4',
 code:'M8 7l-5 5 5 5m8-10 5 5-5 5m-3-13-2 16',
 ai:'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9M8 5.3l8 4.5v4.3',
 search:'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0M15 15l6 6',
 web:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3c-6 5-6 13 0 18 6-5 6-13 0-18',
 calendar:'M4 5h16v15H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2',
 swap:'M4 9l4-4 4 4M8 5v14M12 15l4 4 4-4m-4 4V5',
 bell:'M5 17h14l-2-4V9a5 5 0 1 0-10 0v4zM10 20h4M12 2v2',
 folder:'M3 19V5h7l2 3h9v11zM3 11h18',
 gauge:'M4 17a9 9 0 1 1 16 0M12 14l5-6M6 11h1m5-5v1m5 4h1M10 15a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 check:'M4 12l5 5L20 6',
 pause:'M8 5v14m8-14v14',
 play:'M6 4l13 8-13 8z',
 arrow:'M9 5l7 7-7 7',
 add:'M5 12h14M12 5v14',
 settings:'M3 7h6m4 0h8M3 17h11m4 0h3M9 5h4v4H9zM14 15h4v4h-4z'
};
function symbol(k){return icon(glyphs[k]||glyphs.app)}
function labelWithIcon(k,name,cls='withIcon'){
 const n=el('span',null,cls);n.append(symbol(k),el('span',name));return n;
}
function receiveIcons(obj){
 for(const [name,url] of Object.entries(obj)){
   if(!url.startsWith('data:image/png;base64,'))continue;
   artwork.set(name,url);
   if(name==='_logo')for(const e of document.querySelectorAll('.brandIcon'))e.src=url;
 }
 for(const b of document.querySelectorAll('[data-logo]'))if(obj[b.dataset.logo])installImage(b,obj[b.dataset.logo]);
}
function installImage(box,url){
 const img=el('img');img.alt='';img.src=url;box.replaceChildren(img);box.classList.add('loaded');
}
function badge(key){
 const name=bio(key),b=el('span',null,'badge');b.dataset.logo=key;
 if(artwork.has(key)){installImage(b,artwork.get(key));return b}
 const kind=/spotlight/i.test(name.title)?'search':/safari|chrome|firefox|edge/i.test(name.title)?'web':name.group==='AI'?'ai':name.group==='macOS'?'chip':/code|shell|python|node/i.test(name.title)?'code':'app';
 b.classList.add('kind-'+kind);b.append(symbol(kind));
 if(Date.now()-(iconTime.get(key)||0)>60000&&queueIcons.size<24){
   queueIcons.add(key);
   if(!iconFrame)iconFrame=setTimeout(()=>{
     const names=[...queueIcons];for(const k of names)iconTime.set(k,Date.now());
     queueIcons.clear();iconFrame=0;post('icons',{names});
   });
 }
 return b;
}
function vec(name,attrs={}){
 const v=document.createElementNS('http://www.w3.org/2000/svg',name);
 for(const [k,n] of Object.entries(attrs))v.setAttribute(k,String(n));return v;
}
function ratio(n,total){return Number.isFinite(n)&&n>=0&&Number.isFinite(total)&&total>0?n/total:null}
function pct(x){return x==null||!Number.isFinite(x)?'—':x>0&&x<.01?'<1%':x>.99&&x<1?'>99%':Math.round(100*x)+'%'}
const palette=['var(--blue)','var(--teal)','var(--purple)','var(--amber)','var(--rest)'];
function ring(parts,text,sub='',description=''){
 const box=el('div',null,'dial'),v=vec('svg',{viewBox:'0 0 108 108','aria-hidden':'true'});
 const base={cx:54,cy:54,r:47,'stroke-width':9,fill:'none'};
 v.append(vec('circle',{...base,stroke:'var(--rim)'}));
 const len=Math.PI*94;let offset=0;
 const count=parts.filter(p=>p[0]>0).length;
 for(const [share,color] of parts){
   if(!Number.isFinite(share)||share<=0)continue;
   const arc=Math.min(1,share)*len;const gap=count>1?Math.min(2,arc*.16):0;
   const shape=vec('circle',{...base,stroke:color,'stroke-dasharray':(arc-gap)+' '+(len-arc+gap),'stroke-dashoffset':-offset,transform:'rotate(-90 54 54)'});
   v.append(shape);offset+=arc;
 }
 box.append(v);
 const center=el('div',null,'dialText');
 if(sub===tr('可辨認寫入')){
  const [amount,unit]=text.split(' ');center.append(el('strong',amount),el('span',unit,'diskUnit'));
 }else center.append(el('strong',text));if(sub){const hint=el('small',sub);hint.title=sub;center.append(hint)}box.append(center);
 if(description){box.setAttribute('role','img');box.setAttribute('aria-label',description);box.title=description}
 return box;
}
function singleRing(f,c,note,tip){return ring([[f,c]],pct(f),note,tip)}
function precise(ms){
 if(!(ms>=0))return '—';const s=Math.floor(ms/1000),m=Math.floor(s/60),h=Math.floor(m/60);
 if(ms<10000)return +(ms/1000).toFixed(1)+tr(' 秒');
 if(h>=24)return Math.floor(h/24)+tr(' 天 ')+h%24+tr(' 小時');
 if(h)return h+tr(' 小時 ')+m%60+tr(' 分');
 return m?m+tr(' 分 ')+s%60+tr(' 秒'):s+tr(' 秒');
}
function localDate(t){return t?iso(t).replaceAll('-','/'):''}
function fullTime(t){return t?date(t)+' '+time(t):'—'}
function properSize(x){return x==null?'—':x>=1e12?+(x/1e12).toFixed(2)+' TB':+(x/1e9).toFixed(1)+' GB'}
function gib(n){return n==null?'—':+(n/2**30).toFixed(1)+' GiB'}
function bootAmount(d){
 return d.drives.length&&d.drives.every(d=>Number.isFinite(d.bytes))?d.drives.reduce((a,v)=>a+v.bytes,0):null;
}
function gaugeCard(d,type){
 const mem=type==='ram',m=mem?d.mem:d.system;
 const n=mem?m.inUse:m.available!=null?m.volume-m.available:null,total=mem?m.physical:m.volume;
 const share=ratio(n,total),method=mem?gib:properSize,cap=mem?tr('記憶體'):tr('啟動磁碟');
 const b=el('button',null,'gaugeCard');b.onclick=()=>go(mem?'memory':'health');
 const tip=mem?tr('估計已用實體記憶體，不含檔案快取'):tr('啟動資料卷已用量，和整顆 SSD 的容量不同');
 const info=el('div',null,'dialLegend');
 info.append(el('h3',cap),el('span',share!=null?method(n)+' / '+method(total):tr('用量不明')),el('small',share!=null?(mem?tr('估計可用 '):tr('可用 '))+method(total-n):''));
 b.append(singleRing(share,mem?'var(--teal)':'var(--blue)',tr('已用'),tip),info,symbol('arrow'));return b;
}
function headline(kind,title,txt,hint,to,tip=''){
 const b=el('button',null,'headline');b.onclick=to;
 b.append(labelWithIcon(kind,title),val(txt),el('small',hint));if(tip)b.title=tip;
 return b;
}
function driveDate(d,system){
 if(d?.profile?.date)return tr('啟用 ')+d.profile.date.replaceAll('-','/');
 return system.created?tr('資料卷建立日 ')+localDate(system.created):tr('啟用日未知');
}
function renderHomeStats(){
 const d=data,dr=d.drives.length===1?d.drives[0]:null,a=dr?.health,x=d.today,sys=d.system;
 const age=sys.boot&&d.latest>=sys.boot?precise(d.latest-sys.boot):'';
 const span=x.ms?tr('今日已監測 ')+precise(x.ms):tr('今日監測中');
 const hint=x.ms?(x.gaps||!x.start?tr('分段監測 · 只計已監測時段'):time(x.start,true)+' – '+time(x.stop,true)):tr('等待連續取樣');
 const today=headline('clock',x.ms?span:d.enabled?span:tr('今天未監測'),size(x.ms?x.b:null),hint,()=>go('live',null,null,new Date(d.t).setHours(0,0,0,0)),tr('今天實際監測期間的內建磁碟寫入量'));
 const boot=headline('boot',age?tr('開機 ')+age:tr('開機後寫入'),size(bootAmount(d)),sys.boot?fullTime(sys.boot)+tr(' 開機'):tr('沒有開機時間'),()=>go('health'),tr('從開機到最後取樣，時間包含睡眠'));
 const all=headline('life',a?.hours!=null?tr('累計通電 ')+a.hours.toLocaleString('en-US')+tr(' 小時'):tr('累計寫入'),size(a?.written),dr?driveDate(dr,sys):tr('各磁碟分開顯示'),()=>go('health'),tr('裝置回報的累計寫入，通電時數不等於持有時間'));
 mount($('stats'),today,boot,all);
 mount($('gauges'),gaugeCard(d,'space'),gaugeCard(d,'ram'));
 const device=$('diskSummary'),summary=el('div',null,'diskName');
 const symbolDisk=el('div',null,'deviceMark');symbolDisk.append(symbol('drive'));summary.append(symbolDisk);
 const ident=el('div',null,'grow');ident.append(el('h2',dr?.name||(d.drives.length?tr('內建磁碟 ')+d.drives.length+tr(' 顆'):tr('內建 SSD'))),el('small',dr?properSize(dr.capacity)+' · '+(dr.bsd||'SSD'):tr('查看裝置資訊')));
 summary.append(ident,symbol('arrow'));
 const vitals=el('div',null,'vitals');
 vitals.append(labelWithIcon('temp',a?.temp!=null?a.temp+' °C':'—'),labelWithIcon('gauge',a?tr('耗損 ')+a.used+'%':tr('耗損不明')));
 const flag=el('span',null,a?'driveFlag':'driveFlag muted');
 flag.append(symbol(!a?'info':a.warning||a.errors?'bell':'check'),!a?tr('無健康資料'):a.warning?tr('裝置回報警告'):a.errors?tr('有儲存錯誤'):tr('未收到硬體警告'));
 if(a&&(a.warning||a.errors))flag.classList.add('caution');
 const note=el('small',!dr?tr('各磁碟分開顯示'):!a?tr('暫無法估算何時達 100% 耗損'):a.used>=100?tr('耗損已達 100%'):dr.years!=null?tr('約 ')+dr.years.toFixed(1)+tr(' 年達 100% 耗損'):tr('暫無法估算何時達 100% 耗損'));
 mount(device,summary,vitals,flag,note);device.onclick=()=>go('health');
}
let writerMode=null;
function writers(){
 const d=data,week=writerMode==='week',snap=d.last;
 const rows=week?d.hist.apps:snap?.apps||[],total=week?d.hist.total:rows.reduce((v,x)=>v+x[1],0);
 group('writerMode',[['now',tr('最近一次')],['week',tr('近 7 天')]],week?'week':'now',v=>{writerMode=v;writers()});
 const parts=rows.slice(0,3).map(([k,n],i)=>[ratio(n,total),palette[i]]);
 const shown=rows.slice(0,3).reduce((n,x)=>n+x[1],0);
 if(total>shown)parts.push([ratio(total-shown,total),palette[4]]);
 const click=k=>week?go('power',k,null,null,null,'seven'):go('live',k,snap);
 const now=el('div',null,'writerLegend');
 for(const [i,[k,v]] of rows.slice(0,3).entries()){
    const b=el('button',null,'writer');b._key=k;const dot=el('i',null,'keyDot');dot.style.background=palette[i];
    b.append(dot,badge(k),el('span',bio(k).title,'crop grow'),el('b',size(v)),el('span',pct(ratio(v,total)),'part'));
    b.onclick=()=>click(k);now.append(b);
 }
 if(total>shown){const other=link(tr('其他 ')+pct(ratio(total-shown,total))+' ›',()=>click(null));other.classList.add('other');now.append(other)}
 const label=rows.length?tr('可辨認的程序寫入占比，含所有磁碟，系統核心另列'):'';
 if(rows.length&&total>0)mount($('writers'),ring(parts,size(total),tr('可辨認寫入'),label),now);
 else mount($('writers'),el('div',week?d.importing?tr('正在讀取系統紀錄…'):tr('尚無系統紀錄'):snap?tr('這次沒有可辨認的寫入'):tr('等待下一次取樣'),'empty'));
 putText($('writerSpan'),week?tr('所有磁碟 · 不含核心 ')+size(d.hist.kernel):snap?tr('所有磁碟 · ')+time(snap.t,true)+' – '+time(snap.end,true):tr('所有磁碟'));
 $('toHistory').hidden=!week;$('toNow').hidden=week;$('toNow').disabled=!snap;
 $('writerSpan').title=label;
}
function home(){
 const d=data,last=d.last;renderHomeStats();
 if(!overviewMode)overviewMode=d.diskDays.filter(r=>r.ms).length>1?'seven':'live';
 const weekly=overviewMode==='seven';
 group('overviewMode',[['live',tr('即時')],['seven',tr('近 7 天')]],overviewMode,k=>{
   if(overviewMode===k)return;overviewMode=k;home();enter($('recentPlot'),'X',k==='seven'?5:-5);
 });
 putText($('mainPlotTitle'),weekly?tr('內建 SSD · 每日寫入'):tr('內建 SSD · 寫入速率'));
 const recent=d.recent.slice(-40).map(r=>({...r,b:r.b*1000/r.ms,available:true}));
 const desc=last?tr('最近 ')+precise(last.ms)+tr(' 寫入 ')+size(last.b):d.enabled?tr('正在取樣…'):tr('監測已暫停');
 if(!weekly&&recent.length<3){
    const b=el('button',null,'firstSample');b.disabled=!last;b.onclick=()=>go('live',null,last);
    const left=el('div');left.append(el('small',tr('最近一次取樣')),val(last?size(last.b*1000/last.ms)+'/s':'—'));
    b.append(symbol('life'),left);mount($('recentPlot'),b);putText($('recentRead'),desc);
 }else if(weekly)plot('recentPlot',d.diskDays,'recentRead',(r,i,tick)=>date(r.t),r=>go('live',null,null,r.t),tr('斜線為部分監測，空白為未監測'),tr('沒有監測紀錄'));
 else plot('recentPlot',recent,'recentRead',(r,i,tick)=>tick?time(r.t,true):time(r.t,true)+' – '+time(r.end,true),r=>post('snapshot',{at:r.t}),desc,desc,n=>size(n)+'/s');
 if(!writerMode&&d.hist.apps.length)writerMode='week';
 writers();
}

function curve(rows,cap,id,small=false){
 const W=600,H=small?96:148;
 const svg=vec('svg',{viewBox:'0 0 '+W+' '+H,preserveAspectRatio:'none','aria-hidden':'true',class:'curve'});
 const defs=vec('defs'),gradient=vec('linearGradient',{id:'shade-'+id,x1:'0',x2:'0',y1:'0',y2:'1'});
 for(const [pos,alpha] of [[0,.3],[1,.015]])gradient.append(vec('stop',{offset:pos,'stop-color':'currentColor','stop-opacity':alpha}));
 defs.append(gradient);svg.append(defs);
 let points=[];
 function flush(){
   if(points.length>1){
     const line='M'+points.map(v=>v.join(' ')).join(' L');
     svg.append(vec('path',{d:line+' L'+points.at(-1)[0]+' '+H+' L'+points[0][0]+' '+H+'Z',fill:'url(#shade-'+id+')',stroke:'none'}));
     svg.append(vec('path',{d:line,fill:'none',stroke:'currentColor','stroke-width':small?1.6:2.1,'stroke-linejoin':'round','stroke-linecap':'round','vector-effect':'non-scaling-stroke'}));
   }
   points=[];
 }
 for(const r of rows){
   if(!r.known){flush();continue}
   const x=W*r.x,y=H*(1-(cap?r.b/cap:0));
   points.push([+x.toFixed(3),+y.toFixed(3)]);
 }
 flush();return svg;
}
function plot(id,series,readout,label,click,base,empty,unit=size){
 const box=$(id),info=$(readout),instant=id==='recentPlot'&&overviewMode==='live'||id==='swapPlot'&&swapMode==='sample';
 const chart=el('div',null,'trend'),axis=el('div',null,'trendScale'),grid=el('div',null,'trendGrid');
 const mx=Math.max(0,...series.map(r=>r.b||0));
 const factor=unit===swap?(mx>4*2**30?2**30:mx>=4*2**20||!mx?2**20:1024):1;
 const raw=mx/(factor*4),step=Math.pow(10,Math.floor(Math.log10(raw||1)))/2;
 const cap=mx?Math.ceil(raw/step)*step*4*factor:0;
 const ticks=n=>unit===swap?+(n/factor).toFixed(2)+' '+(factor===2**30?'GiB':factor===2**20?'MiB':'KiB'):unit(n);
 for(let i=0;i<=4;i+=2){
  const n=el('small',cap||!i?ticks(cap*i/4):'');n.style.bottom=i*25+'%';axis.append(n);
 }
 const n=series.length,end=series.at(-1)?.end||0,start=series[0]?.end||0;
 const days=id==='recentPlot'&&overviewMode==='seven';
 if(days)grid.classList.add('byDay');
 const rows=series.map((r,i)=>({...r,x:n===1?.5:instant&&end>start?(r.end-start)/(end-start):i/(n-1),known:r.available!==false&&r.b!=null}));
 if(!days)grid.append(curve(rows,cap,id));
 let lastLabel=-Infinity;
 const limit=id==='recentPlot'?(instant?3:5):7;
 const stride=Math.max(1,Math.ceil(n/limit));
 const single=n===1;
 rows.forEach((r,i)=>{
   const hit=el('button',null,'probe'),dot=el('i');
   const partial=r.ms&&(r.ms+1500<r.end-r.t||days&&i===n-1);
   if(days)hit.style.setProperty('--cx','50%');
   const left=days?i/n:i?(r.x+rows[i-1].x)/2:0,right=days?(i+1)/n:i<n-1?(r.x+rows[i+1].x)/2:1;
   hit.style.left=(100*left)+'%';hit.style.width=(100*(right-left))+'%';
   hit.style.setProperty('--cx',100*((r.x-left)/(right-left||1))+'%');
   const desc=label(r,i,false)+'　'+(r.known?unit(r.b):tr('無紀錄'))+(!instant&&r.ms?tr('　監測 ')+duration(r.ms):'');
   if(r.known){
     if(days)dot.style.height=(cap&&r.b?Math.max(.7,100*r.b/cap):0)+'%';
     else dot.style.bottom=(cap?100*r.b/cap:0)+'%';
     hit.classList.toggle('incomplete',!!partial);
     hit.classList.toggle('dense',n>17&&r.b!==mx&&i!==n-1);
     hit.append(dot);
   }else{hit.classList.add('missing');if(id!=='historyPlot')hit.disabled=true}
   if(days||(i%stride===0&&r.x-lastLabel>=(instant?.31:.105)&&r.x<=(instant?.68:.86))||i===n-1){
     const text=instant?time(r.end,true):id==='historyPlot'&&(scale==='hour'||scale==='date')?time(r.t):id==='historyPlot'&&scale==='month'?monthName(new Date(r.t)):id==='swapPlot'&&swapMode==='hour'?time(r.t):date(r.t);
     const tick=el('small',text);
     tick.className=days||single?'center':i===0?'edgeL':i===n-1?'edgeR':'center';
     hit.append(tick);lastLabel=r.x;
   }
   hit.setAttribute('aria-label',desc);
   hit.setAttribute('aria-pressed',id==='historyPlot'&&at===r.t);
   hit.onmouseenter=hit.onfocus=e=>{box._active=e.currentTarget;putText(info,desc)};
   hit.onmouseleave=hit.onblur=e=>{if(box._active===e.currentTarget){box._active=null;putText(info,base)}};
   hit.onclick=()=>click(r);grid.append(hit);
 });
 if(!rows.some(x=>x.known))grid.append(el('div',empty,'emptyPlot'));
 chart.append(axis,grid);mount(box,chart);
 if(!box._active?.isConnected||box._active.disabled)box._active=null;
 putText(info,box._active?.getAttribute('aria-label')||base);
}
function seriesFor(box,r,k){
 if(!r.bars)return;
 const rows=r.bars.map((v,i)=>({...v,x:r.bars.length===1?.5:i/(r.bars.length-1),known:v.available,b:v.sources?.[k]||0}));
 const peak=Math.max(...rows.map(v=>v.b));
 if(!(peak>0))return;
 const plot=el('div',null,'miniGraph'),legend=el('small',null,'line'),ticks=el('small',null,'line miniTicks');
 plot.append(curve(rows,peak,'local',true));
 const describe=v=>formatBin(v,0,false)+'　'+size(v.b);
 const biggest=rows.find(v=>v.b===peak);
 const intro=tr('最高 ')+size(peak)+'　'+formatBin(biggest,0,false);legend.textContent=intro;
 const fmt=t=>scale==='month'?monthName(new Date(t)):scale==='date'?time(t):scale==='hour'?stamp(t):date(t);
 ticks.append(el('span',fmt(rows[0].t)),el('span',fmt(rows.at(-1).t)));
 for(const v of rows){
   const hit=el('button',null,'miniHit');
   hit.style.left=(v.x*100)+'%';hit.style.bottom=(100*v.b/peak)+'%';
   hit.setAttribute('aria-label',v.b?describe(v):tr('沒有寫入紀錄'));hit.disabled=!v.b;
   hit.setAttribute('aria-pressed',v.t===at);hit.classList.toggle('peak',v===biggest);
   hit.onmouseenter=hit.onfocus=e=>{if(v.b)putText(e.currentTarget.parentElement.nextElementSibling,describe(v))};
   hit.onmouseleave=hit.onblur=e=>putText(e.currentTarget.parentElement.nextElementSibling,intro);
   hit.onclick=()=>pick(v);plot.append(hit);
 }
 box.append(el('h3',tr('各時段寫入量')),plot,legend,ticks);
}
function list(root,rows,click,empty,limit=Infinity,share=false,lead=null,format=size){
 const cells=lead?[lead]:[];
 if(!rows?.length&&!lead)cells.push(el('div',empty,'empty'));
 const shown=(rows||[]).slice(0,limit);
 if(click&&root.matches(':hover')&&root._order?.length===shown.length&&shown.every(([k])=>root._order.includes(k))){
   const order=new Map(root._order.map((k,i)=>[k,i]));shown.sort(([a],[b])=>order.get(a)-order.get(b));
 }
 root._order=shown.map(([k])=>k);
 const sum=root.id==='ranking'?chosen.known:0;
 shown.forEach(([k,v])=>{
   const meta=bio(k),b=el(click?'button':'div',null,'row entry');
   b._key=k;const name=el('span',meta.title,'crop grow');name.title=k;
   b.append(badge(k),name,el('b',format(v)));
   if(sum>0&&share){const p=el('span',pct(ratio(v,sum)),'part');p.title=tr('占可辨認的程序寫入量（含所有磁碟）');b.append(p)}
   if(click){b.onclick=e=>click(k,e.currentTarget);if(k===selection)b.classList.add('current')}
   cells.push(b);
 });
 mount(root,...cells);
}
function memoryStats(){
 const d=data,m=d.lamp,v=d.mem,p=v.physical;
 const use=ratio(v.inUse,p),parts=[v.anon,v.wired,v.compressed].map((n,i)=>[ratio(n,p),palette[i]]);
 const chart=ring(parts,pct(use),tr('已用'),tr('實體記憶體估計用量'));
 const cap=el('div',null,'ramSpec');cap.append(el('h2',tr('實體記憶體')),val(use!=null?gib(v.inUse)+' / '+gib(p):'—'));
 const key=el('div',null,'memoryKey');
 for(const [i,[label,n]] of [['App',v.anon],[tr('系統固定'),v.wired],[tr('壓縮'),v.compressed]].entries()){
    const k=el('span',null,'withIcon');const dot=el('i',null,'keyDot');dot.style.background=palette[i];k.append(dot,label+' '+gib(n));key.append(k);
 }
 cap.append(key);
 const amount=el('div',null,'swapNow'),state=el('span',null,'lamp');
 state.append(el('i',null,'dot level'+m.level),english?'Swap-outs · '+m.seconds+'s':tr('最近 ')+m.seconds+tr(' 秒換出'));
 const shortcut=link(tr('紅燈 ')+m.red+tr(' MiB／60 秒 ›'),()=>editField('red'));shortcut.id='redLimit';
 amount.append(state,val(m.level?swap(m.bytes):'—'),shortcut);
 const space=el('div',null,'swapNow');space.append(el('span',tr('已用交換空間')),val(swap(v.used)),el('small',m.text));
 mount($('memSummary'),chart,cap,amount,space);
}
function driveDetails(dr,d){
 const block=el('article',null,'driveArticle');block._key=dr.id;
 const a=dr.health,pr=dr.profile,sys=d.system;
 const identity=el('div',null,'identity'),img=el('img',null,'brandIcon');img.alt='';if(artwork.has('_logo'))img.src=artwork.get('_logo');
 const name=el('div',null,'grow');name.append(el('h2',dr.name),el('p',[dr.bsd,properSize(dr.capacity),driveDate(dr,sys)].filter(Boolean).join('　·　')));
 const status=labelWithIcon(!a?'info':a.warning||a.errors?'bell':'check',!a?tr('無健康資料'):a.warning?tr('裝置回報警告'):a.errors?tr('有儲存錯誤'):tr('未收到硬體警告'));
 status.classList.add(!a?'muted':a.warning||a.errors?'caution':'healthy');
 identity.append(img,name,status);block.append(identity);
 const facts=el('div',null,'driveFacts');
 for(const [glyph,title,value] of [['life',tr('累計寫入'),size(a?.written)],['clock',tr('累計通電'),a?.hours!=null?a.hours.toLocaleString('en-US')+tr(' 小時'):'—'],['temp',tr('溫度'),a?.temp!=null?a.temp+' °C':'—'],['chip',tr('儲存錯誤'),a?.errors!=null?a.errors+tr(' 次'):'—']]){
   const f=el('div');f.append(labelWithIcon(glyph,title),val(value));facts.append(f);
 }
 block.append(facts);
 const health=el('div',null,'wear');
 const circle=singleRing(a?.used!=null?a.used/100:null,a?.used>=90?'var(--amber)':'var(--purple)',tr('耗損'),tr('裝置估計的耐用度消耗，可能超過 100%'));
 const message=el('div',null,'grow lifeNote');
 const full=a?.used>=100;
 message.append(el('h2',full?tr('耗損已達 100%'):dr.years!=null?tr('約 ')+dr.years.toFixed(1)+tr(' 年達 100% 耗損'):tr('暫無法估算何時達 100% 耗損')));
 if(!a)message.append(el('p',tr('裝置未提供耗損讀數。')));
 else if(!dr.stable)message.append(el('p',tr('無法持續辨識這顆磁碟，只顯示本次讀數。')));
 else if(full)message.append(el('p',tr('已達裝置估計的耐用度，請備份資料並檢查硬體。')));
 else if(dr.years!=null)message.append(el('p',tr('依這顆 SSD 的耗損變化推估，無法預測故障時間。')));
 else message.append(el('p',tr('需觀察至少 30 天、取得 10 天的讀數，且耗損增加至少 2 個百分點。')));
 const points=dr.points||[];
 if(points.length){
   const lo=points[0],hi=points.at(-1);
   const count=new Set(points.map(p=>iso(p.t))).size;
   message.append(el('small',tr('已記錄 ')+count+(english&&count===1?' day · ':tr(' 天　'))+(hi.used===lo.used?tr('耗損維持 ')+hi.used+'%':tr('耗損 ')+lo.used+'% → '+hi.used+'%')));
 }
 health.append(circle,message);block.append(health);
 const target=el('div',null,'limitRow'),tbw=pr?.tbw||0;
 const left=el('div',null,'grow');
 left.append(el('h3',tr('額定總寫入量（TBW）')),el('small',tbw?tr('自行填寫的原廠規格'):tr('尚未填寫原廠規格')));
 target.append(left,el('strong',tbw?tbw+' TB':tr('未知')));
 block.append(target);
 if(tbw&&a?.written!=null){
   const remaining=tbw*1e12-a.written,frac=a.written/(tbw*1e12);
   const text=remaining<=0?tr('已達額定值，請查閱保固條款。'):dr.perDay?tr('依最近 ')+Math.round((points.at(-1).t-points[0].t)/86400000)+tr(' 天日均 ')+size(dr.perDay)+tr(' 推估，約 ')+(remaining/dr.perDay/365.2425).toFixed(1)+tr(' 年達額定值。'):tr('累積滿 7 天的裝置寫入紀錄後估算。');
   block.append(el('p',tr('已寫入額定值的 ')+pct(frac)+(english?'. ':'。')+text));
 }
 if(dr.stable){
  const more=el('details',null,'diskEdit');more._key='profile-'+dr.id;
  more.append(el('summary',tr('設定啟用日與額定總寫入量')));
  const fields=el('div',null,'editDrive'),dateInput=el('input'),limit=el('input');
  dateInput.type='date';dateInput.min='1980-01-01';dateInput.max=iso(d.t);
  dateInput.defaultValue=pr.date||'';dateInput.className='dateData';
  limit.type='number';limit.min=0;limit.max=100000;limit.step='any';limit.placeholder='TB';limit.defaultValue=tbw||'';
  const dateField=el('label',pr.date?tr('啟用日'):tr('啟用日（選填）')),limitField=el('label',tr('總寫入量（TB）'));
  dateField.append(dateInput);limitField.append(limit);
  const ok=el('button',tr('儲存'),'primary');ok.onclick=e=>{
     const [dt,n]=e.currentTarget.parentElement.querySelectorAll('input');
     if(!dt.reportValidity()||!n.reportValidity())return;
     post('profile',{id:dr.id,date:dt.value,tbw:n.value?n.valueAsNumber:0});
  };
  fields.append(dateField,limitField,ok);
  more.append(fields,el('small',tr('不確定時請留空。資料卷建立日可能和 SSD 的啟用日不同。')));block.append(more);
 }
 const diag=el('details',null,'diagnostics');diag.append(el('summary',tr('健康度與裝置日期')));
 for(const [label,text] of [[tr('硬體備援空間'),a?.spare!=null?a.spare+'%':'—'],[tr('資料卷建立日'),localDate(sys.created)||'—'],[tr('最近讀取健康資料'),a?fullTime(a.time):'—']]){
   const r=el('div',null,'line');r.append(el('span',label),el('strong',text));diag.append(r);
 }
 diag.append(el('small',tr('耗損是裝置估計的耐用度消耗。備援空間供硬體替換損耗區塊，不能用來存放檔案。')));block.append(diag);
 return block;
}
function health(){
 const d=data;
 const nodes=d.drives.map(dr=>driveDetails(dr,d));
 if(!nodes.length)nodes.push(el('p',d.enabled?tr('目前讀不到內建磁碟資訊。'):tr('繼續監測後會重新讀取磁碟資訊。')));
 const summary=el('div',null,'volumeStatus');
 const text=el('div',null,'grow');text.append(el('h2',tr('近 14 天日均寫入')),val(d.daily==null?'—':size(d.daily)),el('small',d.daily==null?tr('監測滿全天 95% 的有 ')+d.completeDays+tr(' 天，累積 3 天後顯示平均值。'):tr('合計內建磁碟，採計 ')+d.completeDays+tr(' 天。')));
 summary.append(gaugeCard(d,'space'),text);nodes.push(summary);
 mount($('driveInfo'),...nodes);
}
