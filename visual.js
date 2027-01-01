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
function ramSize(n){return n==null?'—':n>0&&n<2**26?swap(n):+(n/2**30).toFixed(1)+' GB'}
function ramPair(n,total){
 if(n==null||total==null)return '—';
 if(!total)return tr('尚未配置');
 return ramSize(n).replace(/ GB$/,'')+' / '+ramSize(total);
}
function bootAmount(d){
 return d.drives.length&&d.drives.every(d=>Number.isFinite(d.bytes))?d.drives.reduce((a,v)=>a+v.bytes,0):null;
}
function pressure(m){
 return ({1:tr('記憶體壓力正常'),2:tr('記憶體壓力偏高'),4:tr('記憶體壓力過高')})[m.pressure]||tr('記憶體壓力未提供');
}
function swapLabel(v){return tr('交換檔已用 ')+ramSize(v.used)}
function allocationLabel(v){return v.allocated==null?tr('配置量未提供'):v.allocated>0?tr('目前配置 ')+ramSize(v.allocated)+tr('（動態）'):tr('尚未配置交換檔')}
function memoryRing(v){
 const used=ratio(v.inUse,v.physical),inner=ratio(v.used,v.allocated);
 const title='RAM '+ramPair(v.inUse,v.physical)+' · '+swapLabel(v)+' · '+allocationLabel(v);
 const dial=singleRing(used,'var(--teal)','',title),svg=dial.querySelector('svg');
 dial.classList.add('dual');
 if(inner!=null){
   const props={cx:54,cy:54,r:36,'stroke-width':6,fill:'none'};
   svg.append(vec('circle',{...props,stroke:'var(--rim)'}));
   if(inner>0)svg.append(vec('circle',{...props,stroke:'var(--purple)','stroke-dasharray':Math.min(1,inner)*Math.PI*72+' '+Math.PI*72,transform:'rotate(-90 54 54)'}));
 }
 return dial;
}
function ringLabel(title,value,color){
 const n=el('span',null,'radialKey'),key=el('i');key.style.borderColor=color;
 n.append(key,el('b',title),el('span',value));return n;
}
function gaugeCard(d,type){
 const mem=type==='ram',m=mem?d.mem:d.system;
 const n=mem?m.inUse:m.available!=null?m.volume-m.available:null,total=mem?m.physical:m.volume;
 const share=ratio(n,total);
 const b=el('button',null,'gaugeCard');b.onclick=()=>go(mem?'memory':'health');
 const tip=mem?tr('外圈顯示 RAM 用量，內圈顯示交換檔用量。')+' '+allocationLabel(m):tr('啟動資料卷已用量，和整顆 SSD 的容量不同');
 const info=el('div',null,'dialLegend');b.title=tip;
 if(mem){
  info.append(ringLabel('RAM',ramPair(n,total),'var(--teal)'),ringLabel(tr('內圈 · 交換檔'),ramSize(m.used),'var(--purple)'),el('small',allocationLabel(m)),el('small',pressure(m)));
 }else{
  const amount=share!=null?properSize(n).replace(/ GB$/,'')+' / '+properSize(total):'—';
  info.append(el('h3',tr('SSD · 啟動磁碟')),el('span',share==null?tr('用量不明'):n<1e12&&total>=1e12?properSize(n)+' / '+properSize(total):amount),el('small',share!=null?tr('可用 ')+properSize(total-n):''));
 }
 b.append(mem?memoryRing(m):singleRing(share,'var(--blue)',tr('已用'),tip),info,symbol('arrow'));return b;
}
function paintGauges(){
 mount($('gauges'),gaugeCard(data,'space'),gaugeCard(data,'ram'));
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
function yearsText(years){
 return years<1?Math.max(1,Math.round(12*years))+tr(' 個月'):Math.round(years)+tr(' 年');
}
function smartStatus(a){
 return !a?tr('無法讀取 SMART'):a.warning?tr('SMART 有警告'):tr('SMART 無重大警告');
}
function totalCard(x,key,label){
 const has=x?.ms>0;
 let hint=tr('等待取樣');
 if(has)hint=x.complete?(key==='hour'?interval(x.start,x.stop):time(x.start)+' – '+time(x.stop)):tr('實測 ')+precise(x.ms);
 const tip=has?tr('只計有取樣的時段')+' · '+interval(x.start,x.stop):tr('沒有較早的讀數，無法計算這段時間的寫入量。');
 return headline(key==='one'?'clock':'calendar',label,size(has?x.b:null),hint,()=>go('live',null,null,null,null,key),tip);
}
function renderHomeStats(){
 const d=data,dr=d.drives.length===1?d.drives[0]:null,a=dr?.health,sys=d.system;
 const age=sys.boot&&d.latest>=sys.boot?precise(d.latest-sys.boot):'';
 const boot=headline('boot',tr('開機後'),size(bootAmount(d)),age?tr('已開機 ')+age:tr('沒有開機時間'),()=>go('health'),sys.boot?fullTime(sys.boot)+tr(' 開機'):tr('從開機到最後取樣，時間包含睡眠'));
 const all=headline('life',tr('SSD 累計'),size(a?.written),a?.hours!=null?tr('通電 ')+a.hours.toLocaleString('en-US')+tr(' 小時'):dr?driveDate(dr,sys):tr('各磁碟分開顯示'),()=>go('health'),tr('裝置回報的累計寫入，通電時數不等於持有時間'));
 mount($('stats'),totalCard(d.lastHour,'one',tr('近 1 小時')),totalCard(d.lastDay,'hour',tr('近 24 小時')),boot,all);
 
 paintGauges();
 const device=$('diskSummary'),summary=el('div',null,'diskName');
 const symbolDisk=el('div',null,'deviceMark');symbolDisk.append(symbol('drive'));summary.append(symbolDisk);
 const ident=el('div',null,'grow');ident.append(el('h2',dr?.name||(d.drives.length?tr('內建磁碟 ')+d.drives.length+tr(' 顆'):tr('內建 SSD'))),el('small',dr?properSize(dr.capacity)+' · '+(dr.bsd||'SSD'):tr('查看裝置資訊')));
 summary.append(ident,symbol('arrow'));
 const vitals=el('div',null,'vitals');
 vitals.append(labelWithIcon('temp',a?.temp!=null?a.temp+' °C':'—'),labelWithIcon('gauge',a?tr('耗損 ')+a.used+'%':tr('耗損不明')));
 const flag=el('span',null,a?'driveFlag':'driveFlag muted');
 flag.append(symbol(!a?'info':a.warning?'bell':'check'),smartStatus(a));
 if(a?.warning)flag.classList.add('caution');
 const note=el('small',!dr?tr('各磁碟分開顯示'):a?.errors?tr('媒體錯誤 ')+a.errors+tr(' 次'):dr.tbw?tbwLabel(dr.tbw)+' · '+tbwValue(dr.tbw)+(['rated','manual'].includes(dr.tbw.kind)?'':' · '+tr('非官方估算')):tr('查看耗損與壽命估算 ›'));
 mount(device,summary,vitals,flag,note);device.onclick=()=>go('health');
}
let writerMode=null;
function writers(){
 const d=data,week=writerMode==='week',snap=d.last;
 const rows=week?d.appWeek.apps:snap?.apps||[],total=week?d.appWeek.total:rows.reduce((v,x)=>v+x[1],0);
 const gap=$('driveGap');
 const paired=week?d.appWeek:snap;
 const ok=paired&&paired.ext!=null&&paired.b!=null&&paired.ms&&paired.ms===paired.procMs&&paired.ms===paired.ems;
 gap.hidden=!ok;
 if(ok){
   const diff=paired.b+paired.ext-total;
   putText(gap,tr('全部磁碟 − 程式')+' '+(diff<0?'−':'')+size(Math.abs(diff)));
 }
 const parts=rows.slice(0,3).map(([k,n],i)=>[ratio(n,total),palette[i]]);
 const shown=rows.slice(0,3).reduce((n,x)=>n+x[1],0);
 if(total>shown)parts.push([ratio(total-shown,total),palette[4]]);
 const percentages=parts.map(([v])=>100*(v||0)),rounded=percentages.map(Math.floor);
 const extra=100-rounded.reduce((s,n)=>s+n,0);
 percentages.map((v,i)=>[i,v-rounded[i]]).sort((a,b)=>b[1]-a[1]).slice(0,extra).forEach(([i])=>rounded[i]++);
 const click=k=>week?go('live',k,null,null,null,'seven'):go('live',k,snap);
 const now=el('div',null,'writerLegend');
 for(const [i,[k,v]] of rows.slice(0,3).entries()){
    const b=el('button',null,'writer');b._key=k;const dot=el('i',null,'keyDot');dot.style.background=palette[i];
    b.append(dot,badge(k),el('span',bio(k).title,'crop grow'),el('b',size(v)),el('span',rounded[i]+'%','part'));
    b.onclick=()=>click(k);now.append(b);
 }
 if(total>shown){const other=link(tr('其他 ')+rounded.at(-1)+'%'+' ›',()=>click(null));other.classList.add('other');now.append(other)}
 const label=week?tr('程式排行 · 所有磁碟 '):tr('最近一次可辨認的程式寫入量涵蓋所有磁碟，可能漏掉已結束的程序。');
 if(rows.length&&total>0)mount($('writers'),ring(parts,size(total),tr('可辨認寫入'),label),now);
 else mount($('writers'),el('div',week?tr('沒有取樣'):snap?tr('這次沒有可辨認的寫入'):tr('等待下一次取樣'),'empty'));
 putText($('writerSpan'),week?(d.appWeek.first?interval(d.appWeek.first,d.appWeek.last)+' · '+precise(d.appWeek.ms):tr('沒有取樣')):snap?tr('本 App 取樣 · ')+time(snap.t,true)+' – '+time(snap.end,true):tr('所有磁碟'));
 $('toHistory').hidden=!week;$('toNow').hidden=week;$('toNow').disabled=!snap;
 $('writerSpan').title=label;
}
function home(){
 const d=data,last=d.last;renderHomeStats();
 if(!overviewMode)overviewMode=d.appWeek?.ms&&!d.last?'seven':'live';
 const weekly=overviewMode==='seven';
 group('overviewMode',[['live',tr('即時')],['seven',tr('近 7 天')]],overviewMode,k=>{
   if(overviewMode===k)return;overviewMode=k;home();enter($('recentPlot'),'X',k==='seven'?5:-5);
 });
 putText($('writerMode'),weekly?tr('近 7 天'):tr('最近一次'));
 putText($('mainPlotTitle'),weekly?tr('內建 SSD · 每日寫入'):tr('內建 SSD · 寫入速率'));
 const recent=d.recent.slice(-72).map(r=>({...r,b:r.b*1000/r.ms,available:true}));
 const desc=last?tr('最近 ')+precise(last.ms)+tr(' 寫入 ')+size(last.b):d.enabled?tr('正在取樣…'):tr('監測已暫停');
 if(!weekly&&recent.length<3){
    const b=el('button',null,'firstSample');b.disabled=!last;b.onclick=()=>go('live',null,last);
    const left=el('div');left.append(el('small',tr('最近一次取樣')),val(last?size(last.b*1000/last.ms)+'/s':'—'));
    b.append(symbol('life'),left);mount($('recentPlot'),b);putText($('recentRead'),desc);
 }else if(weekly)plot('recentPlot',d.diskDays,'recentRead',(r,i,tick)=>date(r.t),r=>go('live',null,null,r.t),tr('斜線為部分監測，空白為未監測'),tr('沒有監測紀錄'));
 else plot('recentPlot',recent,'recentRead',(r,i,tick)=>tick?time(r.t,true):time(r.t,true)+' – '+time(r.end,true),r=>post('snapshot',{at:r.t}),desc,desc,n=>size(n)+'/s');
 writerMode=weekly?'week':'now';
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
// A single viewport overlay escapes scrolling panels. Its anchor is always
// the visible point, so the tooltip follows keyboard focus and live updates.
let tipAnchor=null;
function hidePoint(){
 tipAnchor?.classList.remove('pointActive');tipAnchor=null;$('pointInfo').hidden=true;
}
function positionPoint(){
 const target=tipAnchor;
 if(!target?.isConnected||target.disabled||!target.getClientRects().length)return hidePoint();
 target.classList.add('pointActive');
 const tip=$('pointInfo'),dot=target.querySelector('i')||target;
 const rect=dot.getBoundingClientRect(),bar=target.closest('.byDay,.miniGraph');
 const x=rect.left+rect.width/2,y=bar?rect.top:rect.top+rect.height/2;
 if(y<0||y>innerHeight)return hidePoint();
 const [datePart,amount,coverage]=target.getAttribute('aria-label').split('　');
 mount(tip,el('small',datePart),el('strong',amount||''),...(coverage?[el('small',coverage)]:[]));
 tip.hidden=false;
 const w=tip.offsetWidth,h=tip.offsetHeight,gap=12;
 const grid=target.closest('.trendGrid,.miniGraph'),plot=grid.getBoundingClientRect();
 const header=document.querySelector('header').getBoundingClientRect();
 const dots=[...grid.querySelectorAll('button[data-xy]')].map(n=>{
   const [a,b]=n.dataset.xy.split(',').map(Number);
   return [plot.left+a*plot.width,plot.bottom-b*plot.height];
 });
 // Score the four positions next to the marker. Keep the bubble inside the
 // window and prefer the side that hides fewer peaks and neighbouring controls.
 const choices=[];
 for(const left of [x+gap,x-gap-w])for(const top of [y-h-gap,y+gap]){
    const dx=Math.max(0,plot.left-left,left+w-plot.right);
    const dy=Math.max(0,plot.top-top,top+h-plot.bottom);
    const clipped=left<8||left+w>innerWidth-8||top<header.bottom||top+h>innerHeight-8;
    const covered=dots.filter(([px,py])=>px>left-4&&px<left+w+4&&py>top-4&&py<top+h+4).length;
    choices.push({left,top,cost:(clipped?10000:0)+dx*8+dy+covered*38});
 }
 const {left,top}=choices.sort((a,b)=>a.cost-b.cost)[0];
 tip.style.left=Math.round(Math.max(8,Math.min(innerWidth-w-8,left)))+'px';
 tip.style.top=Math.round(Math.max(8,Math.min(innerHeight-h-8,top)))+'px';
}
function bindPoint(hit){
 hit.onmouseenter=hit.onfocus=e=>{if(tipAnchor!==e.currentTarget)hidePoint();tipAnchor=e.currentTarget;positionPoint()};
 hit.onmouseleave=hit.onblur=e=>{if(tipAnchor===e.currentTarget)hidePoint()};
}
addEventListener('scroll',hidePoint,true);
addEventListener('resize',hidePoint);
addEventListener('blur',hidePoint);
addEventListener('keydown',e=>{if(e.key==='Escape')hidePoint()});
function plot(id,series,readout,label,click,base,empty,unit=size){
 const box=$(id),info=$(readout),instant=id==='recentPlot'&&overviewMode==='live'||id==='swapPlot'&&swapMode==='sample';
 const chart=el('div',null,'trend'),axis=el('div',null,'trendScale'),grid=el('div',null,'trendGrid');
 const mx=Math.max(0,...series.map(r=>r.b||0));
 const factor=unit===swap?(mx>4*2**30?2**30:mx>=4*2**20||!mx?2**20:1024):1;
 const raw=mx/(factor*4),step=Math.pow(10,Math.floor(Math.log10(raw||1)))/2;
 const cap=mx?Math.ceil(raw/step)*step*4*factor:0;
 const ticks=n=>unit===swap?+(n/factor).toFixed(2)+' '+(factor===2**30?'GB':factor===2**20?'MB':'KB'):unit(n);
 for(let i=0;i<=4;i+=2){
  const n=el('small',cap||!i?ticks(cap*i/4):'');n.style.bottom=i*25+'%';axis.append(n);
 }
 const n=series.length,end=series.at(-1)?.end||0,start=series[0]?.end||0;
 const days=id==='historyPlot'||id==='recentPlot'&&overviewMode==='seven'||id==='swapPlot'&&!instant;
 if(days)grid.classList.add('byDay');
 const rows=series.map((r,i)=>({...r,x:n===1?.5:instant&&end>start?(r.end-start)/(end-start):i/(n-1),known:r.available!==false&&r.b!=null}));
 if(!days)grid.append(curve(rows,cap,id));
 let lastLabel=-Infinity;
 const limit=id==='recentPlot'?(instant?3:5):7;
 const stride=Math.max(1,Math.ceil(n/limit));
 const single=n===1;
 rows.forEach((r,i)=>{
   const hit=el('button',null,'probe'),dot=el('i');
   const partial=r.ms&&(r.ms+1500<r.end-r.t||days&&i===n-1&&id==='recentPlot');
   
   const left=days?i/n:i?(r.x+rows[i-1].x)/2:0,right=days?(i+1)/n:i<n-1?(r.x+rows[i+1].x)/2:1;
   hit.style.left=(100*left)+'%';hit.style.width=(100*(right-left))+'%';
   hit.style.setProperty('--cx',days?'50%':100*((r.x-left)/(right-left||1))+'%');
   if(r.known)hit.dataset.xy=[days?(i+.5)/n:r.x,cap?r.b/cap:0].join(',');
   const desc=label(r,i,false)+'　'+(r.known?unit(r.b):tr('無紀錄'))+(!instant&&r.ms?tr('　監測 ')+duration(r.ms):'');
   if(r.known){
     if(days)dot.style.height=(cap&&r.b?Math.max(.7,100*r.b/cap):0)+'%';
     else dot.style.bottom=(cap?100*r.b/cap:0)+'%';
     hit.classList.toggle('incomplete',!!partial);
     hit.classList.toggle('dense',n>17&&(!mx||r.b!==mx)&&i!==n-1);
     hit.append(dot);
   }else{hit.classList.add('missing');hit.disabled=true}
   if(days&&(n<=7||i%stride===0&&i<n-2)||!days&&(i%stride===0&&r.x-lastLabel>=(instant?.31:.105)&&r.x<=(instant?.68:.86))||i===n-1){
     const text=instant?time(r.end,true):id==='historyPlot'&&(scale==='one'||scale==='hour'||scale==='date')?time(r.first&&r.first>r.t&&r.first<r.end?r.first:r.t):id==='historyPlot'&&scale==='month'?monthName(new Date(r.t)):id==='swapPlot'&&swapMode==='hour'?time(r.t):date(r.t);
     const tick=el('small',text);
     tick.className=days&&n<=7||single?'center':i===0?'edgeL':i===n-1?'edgeR':'center';
     hit.append(tick);lastLabel=r.x;
   }
   hit.setAttribute('aria-label',desc);
   hit.setAttribute('aria-pressed',id==='historyPlot'&&at===r.t);
   bindPoint(hit);
   hit.onclick=()=>click(r);grid.append(hit);
 });
 if(!rows.some(x=>x.known))grid.append(el('div',empty,'emptyPlot'));
 chart.append(axis,grid);mount(box,chart);
 putText(info,base);
 if(tipAnchor)positionPoint();
}
function seriesFor(box,r,k){
 if(!r.bars||r.at!=null)return;
 const rows=r.bars.map(v=>({...v,known:page==='power'?v.available:!!v.procMs,b:v.sources?.[k]||0}));
 while(rows.length>1&&!rows[0].known)rows.shift();
 while(rows.length>1&&!rows.at(-1).known)rows.pop();
 rows.forEach((v,i)=>v.x=(i+.5)/rows.length);
 const peak=Math.max(...rows.map(v=>v.b));
 if(!(peak>0))return;
 const plot=el('div',null,'miniGraph'),legend=el('small',null,'line'),ticks=el('small',null,'line miniTicks');

 const describe=v=>formatBin(v,0,false)+'　'+size(v.b);
 const biggest=rows.find(v=>v.b===peak);
 const intro=tr('最高 ')+size(peak)+'　'+formatBin({...biggest,t:biggest.first??biggest.t,end:biggest.last??biggest.end},0,false);legend.textContent=intro;
 const fmt=t=>scale==='month'?monthName(new Date(t)):scale==='one'||scale==='date'?time(t):scale==='hour'?stamp(t):date(t);
 ticks.append(el('span',fmt(rows[0].t)),el('span',fmt(rows.at(-1).t)));
 for(const v of rows){
   const hit=el('button',null,'miniHit');
   if(v.b)hit.dataset.xy=[v.x,v.b/peak].join(',');
   hit.style.left=(100*(rows.indexOf(v)+.5)/rows.length)+'%';hit.style.bottom='0';hit.style.transform='translateX(-50%)';
   hit.style.width=Math.min(22,65/rows.length*2)+'%';hit.style.maxWidth='18px';hit.style.height=(v.b?Math.max(4,100*v.b/peak):0)+'%';
   hit.style.background='currentColor';hit.style.borderRadius='3px';hit.style.opacity=v===biggest?'1':'.56';
   hit.setAttribute('aria-label',v.b?describe(v):tr('沒有寫入紀錄'));hit.disabled=!v.b;
   hit.setAttribute('aria-pressed',v.t===at);hit.classList.toggle('peak',v===biggest);
   bindPoint(hit);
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
 
 shown.forEach(([k,v])=>{
   const meta=bio(k),b=el(click?'button':'div',null,'row entry');
   b._key=k;const name=el('span',meta.title,'crop grow');name.title=k;
   b.append(badge(k),name,el('b',format(v)));
   if(click){b.onclick=e=>click(k,e.currentTarget);if(k===selection)b.classList.add('current')}
   cells.push(b);
 });
 mount(root,...cells);
}
function memoryStats(){
 const d=data,m=d.lamp,v=d.mem;
 const cap=el('div',null,'ramSpec');
 cap.append(ringLabel('RAM',ramPair(v.inUse,v.physical),'var(--teal)'),ringLabel(tr('內圈 · 交換檔'),ramSize(v.used),'var(--purple)'),el('small',allocationLabel(v)));
 const health=el('small',pressure(v),v.pressure===1?'healthy':v.pressure?'caution':'');health.replaceChildren(el('i',null,'dot level'+m.level),el('span',m.text));health.className='lamp';cap.append(health);
 const amount=el('div',null,'swapNow'),state=el('span',null,'lamp');
 state.append(el('span',tr('最近 ')+Math.max(1,Math.round((m.step||0)/1000)||m.every)+tr(' 秒內換出')));
 amount.append(state,val(m.step?swap(m.added):'—'),el('small',pressure(v)));
 const minute=el('div',null,'swapNow');
 const shortcut=link(tr('燈號設定 ›'),()=>editField('writeRate'));shortcut.id='redLimit';
 minute.append(el('span',m.step?tr('近 ')+m.seconds+tr(' 秒內換出合計'):tr('最近一分鐘')),val(m.step?swap(m.bytes):'—'),shortcut);
 mount($('memSummary'),memoryRing(v),cap,minute,amount);
 const fields=[[tr('App 記憶體'),v.anon],[tr('系統核心記憶體'),v.wired],[tr('已壓縮'),v.compressed]];
 mount($('ramParts'),...fields.map(([k,n])=>el('span',k+' '+ramSize(n))));
}
function sourceButton(text,key){
 const button=link(text+' ↗',()=>post('reference',{key}));return button;
}
function approxTB(n){
 const tb=n/1e12,step=Math.max(1,10**(Math.floor(Math.log10(tb))-1));
 return (Math.round(tb/step)*step).toLocaleString(english?'en-US':'zh-TW')+' TB';
}
function tbwLabel(t){
 return t.kind==='rated'?tr('額定 TBW'):t.kind==='manual'?tr('可寫入總量（TBW）'):tr('預估 TBW');
}
function tbwValue(t){
 return ['rated','manual'].includes(t.kind)?t.tb.toLocaleString(english?'en-US':'zh-TW')+' TB':tr('約 ')+approxTB(t.tb*1e12);
}
function healthProjection(dr){
 const a=dr.health,t=dr.tbw;
 const box=el('div',null,'grow lifeNote');
 if(t){
   const label=el('div',null,'tbwTitle');
   const origin=t.kind==='rated'?tr('原廠規格'):t.kind==='manual'?tr('自行填寫'):tr('非官方估算');
   label.append(el('h2',t.kind==='manual'?tbwLabel(t):tbwLabel(t)+' · '+tr('可寫入總量')),el('span',origin,'tbwOrigin'));
   box.append(label,el('strong',tbwValue(t),'tbwValue'));
   if(t.kind==='rated')box.append(sourceButton(tr('原廠保固規格'),t.source));
   else if(t.kind!=='manual')box.append(el('small',({smart:size(a.written)+' ÷ '+a.used+'% · '+tr('依本機耗損粗估'),peers:tr('同型號 SSD'),capacity:tr('依容量粗估')})[t.kind]));
 }else if(!a)box.append(el('h2',tr('無法讀取耗損資料')));
 else if(a.used<100)box.append(el('h2',tr('累計寫入')),el('strong',size(a.written),'tbwValue'));
 if(a?.used>=100)box.append(el('p',tr('已達裝置估計的耐用度')),el('small',tr('請確認重要資料已備份，並檢查 SSD 狀況。')));
 else if(dr.years!=null)box.append(el('p',tr('預估達到 100% 耗損還需 ')+yearsText(dr.years)));
 else if(t?.kind==='smart'&&a?.hours>0&&a.used>=2&&a.used<100){
   const years=a.hours*(100-a.used)/a.used/8766;
   box.append(el('small',tr('全天開機估算，約 ')+yearsText(years)+tr(' 達 100% 耗損')));
 }
 return box;
}
function evidencePanel(dr){
 const h=dr.hardware||{},a=dr.health,e=dr.estimates||{},s=e.scenario;
 const more=el('details',null,'healthMethod');more._key='estimate-'+dr.id;
 const t=dr.tbw;
 more.append(el('summary',tr('TBW 來源與估算方法')));
 if(t?.kind==='peers')more.append(el('p',tr('以同型號、同容量 SSD 的公開讀數，分別換算到 100% 耗損，再取中位數。')));
 if(t?.kind==='capacity')more.append(el('p',tr('以磁碟容量的 3,000 倍粗估，耗損達 2% 且讀數齊全時，改用本機讀數估算。')),sourceButton(tr('容量估算來源'),t.source));
 if(s&&t?.kind==='smart'){
   more.append(el('h3',tr('依目前耗損比例試算'),'gapTop'));
   const ratio=english?'If wear stays proportional to writes, '+size(a.written)+' at '+a.used+'% gives about '+approxTB(s.total)+' at 100%.':'假設每增加 1% 耗損都要寫入相同的資料量，累計寫入 '+size(a.written)+'、耗損 '+a.used+'%，換算到 100% 約為 '+approxTB(s.total)+'。';
   const step=english?'At '+(a.used+1)+'% for the same writes, the estimate would be '+approxTB(s.higher)+'.':'同樣的寫入量，如果耗損讀數多一格、顯示 '+(a.used+1)+'%，結果就會變成約 '+approxTB(s.higher)+'。';
   if(a.hours>0&&dr.years==null)more.append(el('small',tr('依累計通電時數等比例推算，假設每天通電 24 小時。')));
   more.append(el('p',ratio),el('p',step),el('small',tr('讀數只顯示整數，耗損速度也會變。試算值不能當作原廠額定值或故障上限。')));
 }
 if(h.matches?.length){
   more.append(el('h3',dr.name+' · '+tr('公開讀數'),'gapTop'));
   for(const item of h.matches){
     const r=el('div',null,'line referenceRow');
     const desc=item.machine?item.machine+' '+item.chip:tr('未標機型');
     r.append(el('span',(item.same?tr('相同機型與容量 · '):'')+desc+' · '+(item.gb<1024?item.gb+' GB':item.gb/1024+' TB'),'grow'),
              el('b',tr('寫入 ')+item.tb+' TB · '+tr('耗損 ')+item.percent+'%'),sourceButton(item.label,item.source));more.append(r);
   }
   more.append(el('small',tr('這些是個別裝置當時的讀數。即使型號相同，快閃記憶體廠牌和使用方式也可能不同。這些資料只供比較。')));
 }
 if(dr.stable&&a&&a.used<100){
   more.append(el('h3',tr('耗損達 100% 的時間估算')));
   more.append(el('p',tr('先追蹤同一顆 SSD 至少 30 天。在這段期間，至少要有 10 個不同日期的讀數，且耗損要增加 2 個百分點，例如從 2% 到 4%。')));
   const first=dr.points[0],last=dr.points.at(-1);
   if(first&&last)more.append(el('small',localDate(first.t)+' – '+localDate(last.t)+' · '+e.days+tr(' 個日期有讀數 · 耗損增加 ')+e.change+tr(' 個百分點')));
 }
 const refs=el('div',null,'flex wrap gapTop');
 refs.append(sourceButton(tr('NVMe SMART 欄位'), 'nvme'),sourceButton(tr('NAND 耐用度'), 'endurance'),sourceButton(tr('Apple SSD 與 TBW'),'evidence'));
 more.append(refs);return more;
}
function driveDetails(dr,d){
 const block=el('article',null,'driveArticle');block._key=dr.id;
 const a=dr.health,pr=dr.profile,sys=d.system;
 const identity=el('div',null,'identity'),img=el('img',null,'brandIcon');img.alt='';if(artwork.has('_logo'))img.src=artwork.get('_logo');
 const name=el('div',null,'grow'),h=dr.hardware||{},chip=dr.flash||{};
 const nominal=h.gb>=1024?h.gb/1024+' TB':h.gb?h.gb+' GB':'';
 const nand=chip.type?.toUpperCase().includes('TLC')?'3D TLC':chip.type?.toUpperCase().includes('QLC')?'3D QLC':({1:'SLC',2:'MLC',3:'TLC',4:'QLC'})[chip.bits]||'';
 name.append(el('h2',dr.name),el('p',[h.model,h.chip,nominal?tr('標示容量 ')+nominal:''].filter(Boolean).join(' · ')));
 name.append(el('div',[chip.vendor?'NAND · '+chip.vendor:'',nand,dr.bsd,tr('磁碟回報 ')+properSize(dr.capacity)].filter(Boolean).join(' · '),'deviceMeta'));
 const status=labelWithIcon(!a?'info':a.warning?'bell':'check',smartStatus(a));
 status.classList.add(!a?'muted':a.warning?'caution':'healthy');
 identity.append(img,name,status);block.append(identity);
 if(a?.warning||a?.errors){
    const problems=[tr('備援空間低於門檻'),tr('溫度超出範圍'),tr('儲存可靠度降低'),tr('已進入唯讀模式'),tr('揮發性記憶體備援失效'),tr('持久記憶體區異常')].filter((_,i)=>a.warning&(1<<i));
    if(a.warning&192)problems.push(tr('裝置回報其他重大警告'));
    if(a.errors)problems.push(tr('媒體錯誤 ')+a.errors+tr(' 次'));
    block.append(el('p',problems.join(' · ')+tr('。請確認備份並檢查 SSD。'),'signal'));
 }
 const facts=el('div',null,'driveFacts');
 for(const [glyph,title,value] of [['life',tr('累計寫入'),size(a?.written)],['clock',tr('累計通電'),a?.hours!=null?a.hours.toLocaleString('en-US')+tr(' 小時'):'—'],['temp',tr('溫度'),a?.temp!=null?a.temp+' °C':'—'],['chip',tr('媒體錯誤'),a?.errors!=null?a.errors+tr(' 次'):'—']]){
   const f=el('div');f.append(labelWithIcon(glyph,title),val(value));facts.append(f);
 }
 block.append(facts);
 const health=el('div',null,'wear');
 const circle=singleRing(a?.used!=null?a.used/100:null,a?.used>=90?'var(--amber)':'var(--purple)',tr('耗損'),tr('裝置估計的耐用度消耗，可能超過 100%'));
 const points=dr.points||[];
 health.append(circle,healthProjection(dr));block.append(health);
 const tbw=dr.tbw?.kind==='rated'?dr.tbw.tb:pr?.tbw||0;
 block.append(evidencePanel(dr));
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
  limit.type='number';limit.min=0;limit.max=100000;limit.step='any';limit.placeholder='TB';limit.defaultValue=pr?.tbw||'';
  const dateField=el('label',pr.date?tr('啟用日'):tr('啟用日（選填）')),limitField=el('label',tr('額定寫入量（TB）'));
  dateField.append(dateInput);limitField.append(limit);
  const ok=el('button',tr('儲存'),'primary');ok.onclick=e=>{
     const [dt,n]=e.currentTarget.parentElement.querySelectorAll('input');
     if(!dt.reportValidity()||!n.reportValidity())return;
     post('profile',{id:dr.id,date:dt.value,tbw:n.value?n.valueAsNumber:0});
  };
  if(dr.tbw?.kind==='rated')limitField.hidden=true;
  fields.append(dateField,limitField,ok);
  more.append(fields,el('small',tr('不確定時請留空。資料卷建立日可能和 SSD 的啟用日不同。')));block.append(more);
 }
 const diag=el('details',null,'diagnostics');diag.append(el('summary',tr('健康度與裝置日期')));
 for(const [label,text] of [[tr('啟用日'),pr.date||tr('尚未填寫')],[tr('快閃記憶體廠牌'),chip.vendor||'—'],[tr('NAND 代號'),chip.type||'—'],[tr('SMART 重大警告'),a?.warning!=null?'0x'+a.warning.toString(16).padStart(2,'0'):'—'],[tr('硬體備援空間'),a?.spare!=null?a.spare+'%':'—'],[tr('資料卷建立日'),localDate(sys.created)||'—'],[tr('最近讀取健康資料'),a?fullTime(a.time):'—']]){
   const r=el('div',null,'line');r.append(el('span',label),el('strong',text));diag.append(r);
 }
 diag.append(el('small',tr('SMART 重大警告由 SSD 控制器回報，涵蓋溫度、備援空間與可靠度等狀況。')),el('small',tr('耗損是裝置估計的耐用度消耗。備援空間供硬體替換損耗區塊，不能用來存放檔案。')));block.append(diag);
 return block;
}
function health(){
 const d=data;
 const nodes=d.drives.map(dr=>driveDetails(dr,d));
 if(!nodes.length)nodes.push(el('p',d.enabled?tr('目前讀不到內建磁碟資訊。'):tr('繼續監測後會重新讀取磁碟資訊。')));
 const summary=el('div',null,'volumeStatus');
 const text=el('div',null,'grow');text.append(el('h2',d.daily==null?tr('近 7 天實測寫入'):tr('近 14 天日均寫入')),val(d.daily==null?size(d.appWeek.ms?d.appWeek.b:null):size(d.daily)),el('small',d.daily==null?tr('實測 ')+precise(d.appWeek.ms):tr('合計內建磁碟，採計 ')+d.completeDays+tr(' 天。')));
 if(d.daysInAverage?.length){
    const details=el('details',null,'healthMethod');
    details.append(el('summary',tr('採計日期')),el('small',d.daysInAverage.map(localDate).join(english?', ':'、')),el('small',tr('只計入昨天以前、取樣涵蓋整天至少 95% 的日期。')));text.append(details);
 }
 summary.append(gaugeCard(d,'space'),text);nodes.push(summary);
 mount($('driveInfo'),...nodes);
}
