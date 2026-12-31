'use strict';
const $=id=>document.getElementById(id);
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
function post(type,body={}){window.webkit.messageHandlers.monitor.postMessage({type,...body})}
const pad=n=>String(n).padStart(2,'0');
function date(t){const d=new Date(t);return (d.getMonth()+1)+'/'+d.getDate()}
function iso(t){const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function time(t,sec=false){const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())+(sec?':'+pad(d.getSeconds()):'')}
const stamp=t=>date(t)+' '+time(t);
const interval=(a,b)=>stamp(a)+' – '+(iso(a)===iso(b)?'':date(b)+' ')+time(b);
function size(n){
 if(n==null||!Number.isFinite(n))return '—';
 for(const [u,c] of [['TB',1e12],['GB',1e9],['MB',1e6],['KB',1e3]])if(n>=c)return (n/c).toFixed(c>=1e9?2:1)+' '+u;
 return Math.round(n)+' B';
}
function swap(n){return n==null?'—':n>=1073741824?(n/1073741824).toFixed(2)+' GB':n===0?'0 MB':n<1048576?Math.round(n/1024)+' KB':(n/1048576).toFixed(1)+' MB'}
function clockStamp(t){return t?localDate(t)+' '+time(t,true):'—'}
function exactInterval(a,b){
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)return tr('尚無紀錄');
 const year=new Date(a).getFullYear()!==new Date(b).getFullYear();
 const prefix=t=>year?localDate(t):date(t);
 return prefix(a)+' '+time(a,true)+' – '+(iso(a)===iso(b)?'':prefix(b)+' ')+time(b,true);
}
function duration(ms){if(!ms)return tr('0 秒');if(ms<60000)return Math.max(1,Math.round(ms/1000))+tr(' 秒');if(ms<3600000)return Math.floor(ms/60000)+tr(' 分鐘');return Math.floor(ms/3600000)+tr(' 小時 ')+Math.floor(ms/60000)%60+tr(' 分鐘')}
function val(txt){const e=el('div',null,'value'),[a,...u]=txt.split(' ');e.append(a);if(u.length)e.append(el('span',u.join(' ')));return e}
function link(name,fn){const b=el('button',name,'link');b.onclick=fn;return b}
function icon(d){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',d);svg.append(p);return svg;
}
const pages={
 home:[tr('總覽'),'M3 4h7v6H3zM14 4h7v10h-7zM3 14h7v6H3zM14 18h7v2h-7z'],
 live:[tr('磁碟寫入來源'),'M2 12h5l3-8 4 16 3-8h5'],
 power:[tr('磁碟寫入來源'),'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2'],
 memory:[tr('RAM 與交換檔'),'M2 6h20v11H2zM6 10v3m4-3v3m4-3v3m4-3v3M6 17v3m4-3v3m4-3v3m4-3v3'],
 health:[tr('SSD 健康度'),'M3 17l2-11h14l2 11M3 14h18v6H3zM16 17h2M7 10h10'],
 alerts:[tr('警報紀錄'),'M5 16h14l-2-4V9a5 5 0 0 0-10 0v3zM10 20h4M12 2v2'],
 settings:[tr('設定'),'M4 7h5m4 0h7M4 17h9m4 0h3M9 5h4v4H9zM13 15h4v4h-4z']
};
let overviewMode=null;
let data,page='home',chosen=null,filter=tr('全部'),selection=null,scale='hour',at=null,custom=null,edits=false,focusSample=null;
for(const [id,[title,d]] of Object.entries(pages)){
 if(id==='power')continue;
 const b=id==='settings'?$('settingsNav'):el('button',title);
 b.prepend(icon(d));b.dataset.page=id;b.onclick=()=>go(id==='live'&&page==='power'?'power':id);
 if(id!=='settings')$('nav').append(b);
}
$('refresh').append(icon('M20 12a8 8 0 1 1-2-5M18 2v5h-5'));
// Keep controls, focused text and scroll containers alive across background updates.
function putText(node,text){
 if(node.textContent!==text)node.textContent=text;
}
function mount(parent,...children){
 const keyed=new Map();
 for(const child of parent.children)if(child._key!=null)keyed.set(child._key,child);
 let pos=parent.firstChild;
 for(const n of children){
  const cur=n._key!=null?keyed.get(n._key):(pos?._key==null?pos:null);
  if(!cur||cur.nodeName!==n.nodeName){
   parent.insertBefore(n,pos);
   continue;
  }
  if(cur!==pos){
   if(parent.moveBefore&&parent.isConnected)parent.moveBefore(cur,pos);
   else parent.insertBefore(cur,pos);
  }
  if(n.nodeType===3){
   if(cur.data!==n.data)cur.data=n.data;
  }else{
   for(const name of cur.getAttributeNames())if(!n.hasAttribute(name)&&name!=='open')cur.removeAttribute(name);
   for(const {name,value} of n.attributes)if(name!=='open'&&cur.getAttribute(name)!==value)cur.setAttribute(name,value);
   for(const key of ['onclick','onmouseenter','onmouseleave','onfocus','onblur'])if(n[key]||cur[key])cur[key]=n[key];
   mount(cur,...n.childNodes);
  }
  pos=cur.nextSibling;
 }
 while(pos){const next=pos.nextSibling;pos.remove();pos=next}
}
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const root=document.documentElement;
let pressed=false,heldModel=null,heldLamp=null,frameRestore=0;
function keyboardMode(value){root.classList.toggle('keyboard',value)}
addEventListener('keydown',()=>keyboardMode(true),true);
addEventListener('pointerdown',e=>{
 keyboardMode(false);
 if(e.button===0&&e.target.closest('button,summary,label,input'))pressed=true;
},true);
function release(){
 if(!pressed)return;
 pressed=false;
 // Wait until WebKit has dispatched the corresponding click.
 cancelAnimationFrame(frameRestore);
 frameRestore=requestAnimationFrame(()=>{
   if(pressed)return;
   const m=heldModel,l=heldLamp;heldModel=heldLamp=null;
   if(m)render(m);
   if(l)paintLamp(l);
 });
}
for(const event of ['pointerup','pointercancel'])addEventListener(event,release,true);
addEventListener('blur',release);
function glide(container,button,animate){
 const thumb=container.querySelector(':scope > .thumb');
 if(!thumb)return;
 if(!button||!button.offsetWidth){thumb.hidden=true;return}
 const vertical=container.id==='nav';
 const motion=document.visibilityState==='visible'&&animate&&!thumb.hidden&&!reduce.matches&&!root.classList.contains('keyboard');
 clearTimeout(thumb.settle);
 thumb.classList.toggle('glide',motion);thumb.hidden=false;
 // WebKit may suspend composited transitions while a window is obscured.
 // Always commit the real selection once the interaction is over.
 if(motion)thumb.settle=setTimeout(()=>thumb.classList.remove('glide'),230);
 thumb.style.transform=vertical?'translateY('+button.offsetTop+'px)':
    'translateX('+button.offsetLeft+'px) scaleX('+(button.offsetWidth/64)+')';
}
function mark(root,key,animate){
 let target;
 for(const b of root.querySelectorAll('button')){
  const hit=b.dataset.value===key;
  if(b.getAttribute('aria-pressed')!==String(hit))b.setAttribute('aria-pressed',hit);
  if(hit)target=b;
 }
 glide(root,target,animate);
}
function group(id,pairs,current,cb){
 const box=$(id);
 const keys=pairs.map(x=>x[0]).join('|');
 if(box.dataset.keys!==keys){box.replaceChildren();box.dataset.keys=keys}
 if(!box.firstElementChild){
   for(const [key,txt] of pairs){
     const b=el('button',txt);b.dataset.value=key;
     b.onclick=()=>{mark(box,key,true);box.choose(key)};
     box.append(b);
   }
   const thumb=el('span',null,'thumb');thumb.hidden=true;thumb.setAttribute('aria-hidden','true');box.append(thumb);
 }
 box.choose=cb;mark(box,current,box.dataset.ready==='yes');box.dataset.ready='yes';
}
function navTo(id,animate=true){
 let current;
 for(const e of document.querySelectorAll('[data-page]')){
   const hit=e.dataset.page===(id==='power'?'live':id);
   e.setAttribute('aria-current',hit);
   if(hit&&e.parentElement===$('nav'))current=e;
 }
 glide($('nav'),current,animate);
}
document.addEventListener('visibilitychange',()=>{
   if(!document.hidden){
     navTo(pending?.id||page,false);
     for(const box of document.querySelectorAll('.segments'))glide(box,box.querySelector('[aria-pressed=true]'),false);
   }
 });
const navThumb=el('span',null,'thumb');navThumb.hidden=true;navThumb.setAttribute('aria-hidden','true');$('nav').append(navThumb);
addEventListener('resize',()=>{
 for(const box of document.querySelectorAll('.segments:not([hidden])'))glide(box,box.querySelector('[aria-pressed=true]'),false);
 navTo(pending?.id||page,false);
});
const motion=new WeakMap();
function enter(node,axis='X',distance=6){
 if(reduce.matches||root.classList.contains('keyboard'))return;
 const old=motion.get(node);
 const start=old?.playState==='running'?getComputedStyle(node).transform:'translate'+axis+'('+distance+'px)';
 old?.cancel();
 const a=node.animate([{transform:start},{transform:'translate(0px,0px)'}],{duration:180,easing:'cubic-bezier(0.23,1,0.32,1)'});
 motion.set(node,a);
}
let pending=null,seq=0,visibleRequest=0;
const remembered=new Map();
function remember(){
 if((page==='live'||page==='power')&&!focusSample)remembered.set(page,{scale,at,custom,filter,selection,search:$('find').value,scroll:$('main').scrollTop,detail:$('detail').scrollTop});
}
function ask(id,options,route=false){
 const requestId=++seq;
 pending={id,options,route,requestId};
 $('main').setAttribute('aria-busy','true');
 post('query',{mode:id,scale:options.scale,at:options.at,custom:options.custom,requestId});
}
function go(id,source=null,snapshot=null,day=null,point=null,prefer=null){
 if(!pages[id])return;
 const pickSource=id==='live'||id==='power';
 const jump=prefer!=null||source!=null||!!snapshot||day!=null||point!=null;
 if(!jump&&page===id&&data&&!focusSample){
   if(pending){pending=null;navTo(page);$('main').removeAttribute('aria-busy');if(pickSource)ask(id,{scale,at,custom})}
   return;
 }
 remember();navTo(id,!!data);
 const opts=(!jump&&remembered.get(id))||{selection:source,filter:tr('全部'),search:'',scale:day?'date':prefer||(id==='power'?'seven':'hour'),custom:day,at:point};
 if(pickSource&&!snapshot){
    ask(id,opts,true);
    return;
 }
 pending=null;$('main').removeAttribute('aria-busy');
 commitPage(id,opts,snapshot);
}
function commitPage(id,opts,snapshot=null){
 hidePoint();
 const previous=page;
 page=id;selection=opts.selection??null;filter=opts.filter||tr('全部');$('find').value=opts.search||'';
 focusSample=snapshot;custom=opts.custom;at=opts.at;scale=opts.scale;
 const selected=['live','power'].includes(id)?'sources':id;
 post('visibleRange',{active:selected==='sources'&&!snapshot,memory:id==='memory'});
 for(const section of document.querySelectorAll('main > section'))section.hidden=section.id!==selected;
 putText($('title'),id==='home'?tr('內建 SSD 寫入量'):pages[id][0]);$('feedback').hidden=true;
 $('refresh').hidden=['power','settings','alerts'].includes(id);
 $('memoryBtn').hidden=id==='memory';
 if(data){draw();warnings(data)}
 $('main').scrollTop=opts.scroll||0;$('detail').scrollTop=opts.detail||0;
 if(data&&id!==previous){
  const order=Object.keys(pages);
  enter($(selected),'Y',order.indexOf(id)>order.indexOf(previous)?6:-6);
 }
}
function requestRange(newScale,point=null,day=null){
 hidePoint();
 if(pending?.route){navTo(page);pending=null}
 ask(page,{scale:newScale,at:point,custom:day});
}
function pick(r){requestRange(scale,(pending?.options.at??at)===r.t?null:r.t,custom)}
function changeScale(k){requestRange(k)}
$('onDate').onchange=()=>{
 const v=$('onDate').value;
 if(!v)return changeScale(page==='power'?'seven':'hour');
 requestRange('date',null,+new Date(v+'T00:00:00'));
};
$('deselect').onclick=()=>focusSample?changeScale('hour'):requestRange(scale,null,custom);
$('find').oninput=()=>{selection=null;showRanking()};
function accept(m){
 const token=m.range?.requestId||0;
 if(pending){
   if(token!==pending.requestId)return false;
   const {id,options:o,route}=pending;pending=null;
   $('main').removeAttribute('aria-busy');visibleRequest=token;
   if(route){commitPage(id,o);return false}
   const changed=scale!==o.scale||!!focusSample||custom!==o.custom||at!==o.at;
   scale=o.scale;at=o.at;custom=o.custom;focusSample=null;
   if(changed){$('ranking')._order=null;$('detail').scrollTop=0;if(at===null)selection=null}
   sources();
   if(changed)enter($('historyPlot'),'X',4);
   return false;
 }
 return !!focusSample||!['live','power'].includes(page)||token===visibleRequest;
}

$('memoryBtn').onclick=()=>go('memory');
$('toLive').onclick=()=>overviewMode==='seven'?go('live',null,null,null,null,'seven'):go('live',null,null,null,null,'hour');
function openSnapshot({snapshot}){if(snapshot)go('live',null,snapshot);else go('live')}
$('toNow').onclick=()=>go('live',null,data.last);
$('toHistory').onclick=()=>go('power',null,null,null,null,'seven');
$('analysisButton').onclick=()=>go(writerMode==='week'?'power':'live',null,writerMode==='week'?null:data.last,null,null,writerMode==='week'?'seven':'hour');
function paintLamp(m,full=false){
 if(pressed){heldLamp=m;return}
 heldLamp=null;
 if(data){data.lamp=m;if(m.memory&&data.enabled)data.mem=m.memory}
 const sec=Math.max(1,Math.round(m.step/1000)||m.every);
 const title=m.level===1?(english?'No swap-outs · '+sec+'s':sec+' 秒內無換出'):m.level?m.text+' · '+swap(m.added):m.text;
 mount($('smallLamp'),el('i',null,'dot level'+m.level),el('span',title));
 $('memoryBtn').title=tr('換出是指 macOS 把部分記憶體資料暫存到啟動磁碟。');
 if(!full&&data&&page==='memory'){memoryStats();if(swapMode==='sample')drawSwapPlot(data)}
 if(!full&&data&&page==='home')paintGauges();
}
function formatBin(r,i,tick){
 const d=new Date(r.t);
 if(!tick)return scale==='one'||scale==='hour'||scale==='date'?exactInterval(r.t,r.end):interval(r.t,r.end);
 if(scale==='one'||scale==='hour'||scale==='date')return i%3===0?time(r.t):'';
 if(scale==='month')return monthName(d);
 if(scale==='week')return i%4===0?date(r.t):'';
 return date(r.t);
}

function sources(){
 const sys=page==='power',d=data;
 group('dataMode',[['live',tr('本 App 取樣')],['power',tr('macOS 歷史紀錄')]],page,id=>{
   if(page===id&&!focusSample)return;
   const target=focusSample?'hour':scale==='one'&&id==='power'?'hour':scale;
   remember();navTo(id);ask(id,{scale:target,at:focusSample||target!==scale?null:at,custom:focusSample?null:custom,filter,search:$('find').value,selection},true);
 });
 if(!focusSample&&(d.range.mode!==page||d.range.scale!==scale))return;
 const f=focusSample;
 const r=chosen=f?{...f,first:f.t,last:f.end,parts:f.detail,procMs:f.procMs??f.ms,known:f.apps.reduce((n,v)=>n+v[1],0)}:d.range;
 at=r.at??null;
 $('sync').hidden=!sys;$('sync').disabled=d.importing||!d.cfg.imports;
 if(document.activeElement!==$('onDate')||custom!=null){
   $('onDate').max=iso(d.t);
   if($('onDate').value!==(custom?iso(custom):''))$('onDate').value=custom?iso(custom):'';
 }
 $('onDate').parentElement.classList.toggle('filled',custom!=null);
 const periods=[['hour',tr('24 小時')],['seven',tr('7 天')],['day',tr('14 天')],['week',tr('27 週')],['month',tr('7 個月')]];
 if(!sys)periods.unshift(['one',tr('1 小時')]);
 group('periods',periods,f?'':scale,changeScale);
 putText($('scope'),sys?tr('macOS 保留的程式群組寫入量，涵蓋所有磁碟'):tr('本 App 取樣期間的內建 SSD 與各程式寫入量'));
 putText($('method'),sys?tr('系統紀錄依每筆結束時間歸入時段，不代表整段都有寫入。系統核心可能代其他程式寫入，因此另列，不計入圖表總量。'):tr('短暫執行或權限受限的程序可能漏記。'));
 $('partial').hidden=!!f||sys||!r.bars.some(v=>v.ms&&v.ms+1500<v.end-v.t);
 putText($('binUnit'),f?'':({one:tr('每 5 分鐘'),hour:tr('每小時'),date:tr('每小時'),day:tr('每天'),seven:tr('每天'),week:tr('每週'),month:tr('每月')})[scale]);
 putText($('plotLabel'),sys?tr('程式寫入 · 所有磁碟（核心另列）'):f?tr('本次內建 SSD 寫入'):tr('內建 SSD 寫入量'));
 putText($('total'),(at!==null?date(at)+'　':'')+size(r.b));
 $('historyPlot').hidden=!!f;
 const span=r.first?tr('有紀錄的時段 ')+interval(r.first,r.last):tr('所選時段沒有紀錄');
 const roll=!f&&!sys&&at==null?(scale==='one'?d.lastHour:scale==='hour'?d.lastDay:null):null;
 const note=$('counterNote');
 note.hidden=!(roll?.ms>0&&(r.b==null||Math.abs(roll.b-r.b)>1));
 if(!note.hidden)putText(note,english?'The overview includes '+size(roll.b)+' from drive counters. This chart includes only sampled intervals.':'總覽的 '+size(roll.b)+' 來自磁碟計數器。下圖只計本 App 有取樣的時段。');
 if(!f)plot('historyPlot',r.bars,'hover',formatBin,pick,span+(sys?'':tr('　已監測 ')+duration(r.ms)),sys?tr('這段時間沒有系統紀錄。'):tr('這段時間尚未監測。'));
 else putText($('hover'),exactInterval(f.t,f.end));
 $('deselect').hidden=!f&&at==null;
 putText($('deselect'),f?tr('返回各時段'):tr('顯示全部時段'));
 putText($('periodNote'),sys?(d.importing?tr('正在讀取系統紀錄…'):!d.cfg.imports?tr('系統紀錄匯入已關閉。'):d.imp?.errors?tr('部分系統紀錄無法讀取。'):d.imp?.oldest?tr('系統目前提供 ')+interval(d.imp.oldest,d.imp.last)+tr(' 的紀錄。'):tr('系統目前沒有可用紀錄。')):(r.ext!=null?tr('其他磁碟同期寫入 ')+size(r.ext)+(english?'.':'。'):tr('讀不到其他磁碟的資料。')));
 const text=[];
 if(r.pages!=null)text.push(tr('同期記憶體換出 ')+swap(Math.round(r.pages)*d.pageSize));
 if(!sys&&r.ems>0&&Math.abs(r.ems-r.ms)>1000)text.push(tr('其他磁碟取樣時間 ')+duration(r.ems));
 if(!sys&&r.ext>0)text.push(tr('其他磁碟同時也有寫入，無法只靠程序判斷寫到哪顆磁碟。'));
 $('readMore').classList.toggle('attention',sys&&!!d.imp?.errors||!sys&&r.ext>0);
 putText($('readMore').querySelector('summary'),sys&&d.imp?.errors?tr('部分系統紀錄無法讀取'):!sys&&r.ext>0?tr('其他磁碟同期寫入 ')+size(r.ext):tr('統計與資料範圍'));
 putText($('contextInfo'),text.join('　'));
 showRanking();
}
function rangeTitle(r){
 if(focusSample)return exactInterval(r.t,r.end);
 if(r.from==null||r.to==null)return tr('尚無紀錄');
 const hours=scale==='one'||scale==='hour'||scale==='date';
 return hours?exactInterval(r.from,r.to):interval(r.from,r.to);
}
function showRanking(){
 const r=chosen;if(!r)return;
 const sys=page==='power';
 const options=[tr('全部'),'AI','App','macOS',tr('其他')];group('filters',options.map(t=>[t,t]),filter,k=>{if(filter===k)return;filter=k;selection=null;$('detail').scrollTop=0;showRanking()});
 const range=rangeTitle(r);
 putText($('rankTime'),range);
 putText($('rankDomain'),tr('程式寫入 · 所有磁碟'));
 putText($('rankScope'),sys?tr('已排除系統核心，百分比依可辨認的程式寫入量計算。'):tr('程式可能寫到外接磁碟，部分寫入無法辨認來源。兩個總量不能相減。'));
 const search=$('find').value.trim().toLowerCase();
 const rows=r.apps.filter(([k])=>{
   const item=bio(k);
   return (filter===tr('全部')||item.group===filter)&&(!search||[k,item.title,item.work].some(x=>x.toLowerCase().includes(search))||r.parts.some(x=>x.name===k&&x.exe.toLowerCase().includes(search)));
 });
 const sum=rows.reduce((n,v)=>n+v[1],0),selected=filter!==tr('全部')||!!search;
 const scope=selected?tr('篩選結果 '):tr('可辨認的寫入 ');
 const coverage=sys?'':tr(' · 取樣 ')+duration(r.procMs);
 putText($('subtotal'),scope+size(rows.length?sum:r.known>0||r.procMs?0:null)+(selected?tr(' ／全部 ')+size(r.known):'')+coverage);
 $('subtotal').title=tr('百分比以同一時段所有可辨認的程式寫入量為分母。');
 if(!rows.some(x=>x[0]===selection)&&!(selection==='com.apple.kernel_task'&&r.kernel>0&&[tr('全部'),'macOS'].includes(filter)&&(!search||tr('系統核心 kernel_task').toLowerCase().includes(search))))selection=rows[0]?.[0]||null;
 const click=(k,b)=>{
   if(selection===k)return;
   selection=k;$('detail').scrollTop=0;for(const el of $('ranking').children)el.classList.toggle('current',el===b);detail();enter($('detail'),'X',5);
 };
 let lead=null;
 if(sys&&r.kernel>0&&[tr('全部'),'macOS'].includes(filter)&&(!search||tr('系統核心 kernel_task').toLowerCase().includes(search))){
   const b=el('button',null,'row entry');b.append(badge('com.apple.kernel_task'),el('span',tr('系統核心（另列）'),'grow'),size(r.kernel));b._key='com.apple.kernel_task';b.onclick=e=>click('com.apple.kernel_task',e.currentTarget);
   b.classList.toggle('current',selection==='com.apple.kernel_task');lead=b;
 }
 list($('ranking'),rows,click,search||filter!==tr('全部')?tr('沒有符合條件的來源。'):sys?tr('沒有可辨認的寫入紀錄。'):r.procMs?tr('沒有觀察到程序寫入。'):tr('這段時間沒有程序寫入資料。'),Infinity,true,lead);
 detail();
}
function detail(){
 const box=el('div'),r=chosen,k=selection,sys=page==='power';
 if(!k){box.append(el('h2',tr('來源明細')),el('p',tr('選擇有紀錄的時段或更改篩選條件。')));mount($('detail'),...box.childNodes);updateScrollHint();return}
 const meta=bio(k),v=r.apps.find(x=>x[0]===k)?.[1]??r.kernel;
 const heading=el('div',null,'sourceHeading'),identity=el('div',null,'grow');
 identity.append(el('h2',meta.title),el('small',meta.group+tr(' · 所有磁碟')),el('small',rangeTitle(r),'detailTime'));
 heading.append(badge(k),identity);box.append(heading);
 const figure=el('div',null,'line'),fraction=ratio(v,r.known);figure.append(val(size(v)));
 if(k!=='com.apple.kernel_task'&&fraction!=null)figure.append(singleRing(fraction,'var(--blue)','',tr('占可辨認的程序寫入量（含所有磁碟）')));
 box.append(figure);
 if(k!=='com.apple.kernel_task'&&fraction!=null)box.append(el('small',tr('占同期可辨認寫入量 ')+pct(fraction)+tr('，含外接磁碟。')));
 if(meta.work)box.append(el('p',meta.work));
 if(meta.title!==k)heading.title=k;
 const parts=r.parts.filter(x=>x.name===k);
 if(!sys&&parts.length){
   const reported=parts.reduce((total,v)=>total+v.b,0);
   if(reported+1<v)box.append(el('small',tr('以下明細只保留每小時寫入量最高的 150 項程序，其餘未列出。')));
   const repeated=parts.length===1&&parts[0].exe===meta.title&&Math.abs(parts[0].b-v)<1;
   if(!repeated)box.append(el('h3',tr('程序明細')));
   for(const part of repeated?[]:parts){
     const row=el('div',null,'row'),info=el('div',part.exe,'grow wide');
     info.append(el('small',({app:tr('依執行檔辨認'),parent:tr('依啟動它的上層程序辨認'),process:tr('僅能辨認程序名稱')})[part.rel]||''));
     row.append(info,el('span',size(part.b)));box.append(row);
   }
   const h=[...new Set(parts.flatMap(p=>p.hints||[]))];
   if(h.length)box.append(el('h3',tr('內建磁碟上開啟的檔案類別')),el('p',h.map(a=>hintNames[a]).join(english?', ':'、')),el('small',tr('取樣時程序正開著這些近期有變動的可寫檔案，無法確認各檔寫入量。')));
 }
 seriesFor(box,r,k);
 const high=parts.slice().sort((a,b)=>b.peak-a.peak)[0];
 if(high?.peak){
   box.append(el('h3',sys?tr('最大單筆紀錄'):tr('單次取樣的最高寫入量')),el('p',size(high.peak)+'　'+(sys?interval(high.from,high.to):date(high.from)+' '+time(high.from,true)+' – '+time(high.to,true))));
   if(!sys)box.append(el('small',high.exe+' · '+duration(high.to-high.from)));
   if(scale!=='date')box.append(link(tr('查看當天各時段 ›'),()=>{
     const t=new Date(high.to-1);const h=t.setMinutes(0,0,0);go(page,k,null,t.setHours(0,0,0,0),h);
   }));
 }
 if(k==='com.apple.kernel_task'){
   box.append(el('h3',tr('同期記憶體換出')),el('p',swap(r.pages==null?null:r.pages*data.pageSize)),el('small',tr('依換出頁數換算，和核心寫入量可能重疊。')));
 }
 const help=el('details',null,'explain');help._key=k;
 help.append(el('summary',tr('辨認依據與限制')),el('div',k,'mono'));
 if(meta.check)help.append(el('small',meta.check));
 help.append(el('small',tr('占比以同時段全部可辨認的程序寫入量計算，包括外接磁碟。')));
 if(sys)help.append(el('small',tr('系統紀錄只能辨認程式群組，無法分辨程序或寫到哪顆磁碟。')));
 box.append(help);
 mount($('detail'),...box.childNodes);updateScrollHint();if(tipAnchor)positionPoint();
}
function updateScrollHint(){
 const panel=$('detail');
 panel.classList.toggle('moreBelow',panel.scrollTop+panel.clientHeight<panel.scrollHeight-6);
}
$('detail').addEventListener('scroll',updateScrollHint,{passive:true});
addEventListener('resize',updateScrollHint);

let swapMode='sample';
function drawSwapPlot(d){
 const recent=swapMode==='sample',hours=swapMode==='hour';
 const pulse=(d.lamp.points||[]).map(([t,end,b])=>({t,end,b,available:true}));
 const rows=recent?pulse:(hours?d.systemHours:d.hist.bars).map(r=>({...r,ms:0,b:r.pages==null?null:Math.round(r.pages)*d.pageSize,available:r.pages!=null}));
 const source=recent?(pulse.length?tr('本 App 取樣 · ')+exactInterval(pulse[0].t,pulse.at(-1).end):tr('等待取樣')):tr('macOS 歷史紀錄 · 依結束時間分組');
 const fmt=(r,i,tick)=>tick?(recent?(i%8===0?time(r.t):''):hours?(i%3===0?time(r.t):''):date(r.t)):recent?time(r.t,true)+' – '+time(r.end,true):interval(r.t,r.end);
 const peakRow=rows.filter(r=>r.available).sort((a,b)=>b.b-a.b)[0];
 const summary=peakRow?.b>0?tr('最高 ')+swap(peakRow.b)+'　'+fmt(peakRow,0,false):peakRow?tr('這段時間沒有新增換出。'):'';
 plot('swapPlot',rows,'swapRead',fmt,r=>{
   if(recent){
     const snap=d.recent.find(x=>x.t<r.end&&x.end>=r.end);
     if(snap)post('snapshot',{at:snap.t});else go('live',null,null,null,null,'one');
   }
   else go('power',null,null,new Date(r.t).setHours(0,0,0,0),hours?r.t:null);
 },summary,recent?tr('尚未取得連續的換出資料。'):tr('系統沒有這段時間的換出紀錄。'),swap);
 putText($('swapSource'),source);

}
function memory(){
 const d=data,limit=d.lamp.red;memoryStats();
 group('swapMode',[['sample',tr('即時')],['hour',tr('24 小時')],['seven',tr('7 天')]],swapMode,key=>{
    if(key===swapMode)return;
    swapMode=key;memory();enter($('swapPlot'),'X',4);
 });
 drawSwapPlot(d);
 const l=el('div');
 for(const [i,name,txt] of [[1,tr('綠燈'),tr('這次沒有新增換出。')],[2,tr('橘燈'),tr('這次有換出，近一分鐘合計未達 ')+limit+' MB'],[3,tr('紅燈'),tr('這次有換出，近一分鐘合計至少 ')+limit+' MB']])l.append(el('i',null,'dot level'+i),el('b',name),el('span',txt));
 mount($('legend'),...l.childNodes);
 list($('ramList'),d.ram,null,tr('目前讀不到記憶體資料。'),8,true,null,swap);
 const peak=d.hist.peak,box=el('div');
 const hit=d.alerts.find(x=>x.key==='swap'),event=el('div');
 $('redEvent').hidden=!hit||!peak;
 if(hit){
    event.append(el('h2',tr('最近一次紅燈')),el('p',clockStamp(hit.t)+'　'+hit.message));
    event.append(link(tr('查看警報紀錄 ›'),()=>{logMode='events';go('alerts')}));
    if(!peak)mount(box,...Array.from(event.childNodes).slice(1));
 }
 mount($('redEvent'),...event.childNodes);
 putText($('peakLabel'),peak?tr('macOS 紀錄 · 近 7 天換出高峰'):hit?tr('最近一次紅燈'):tr('近 7 天換出高峰'));
 if(peak){
   box.append(val(swap(peak.pages*d.pageSize)),el('p',interval(peak.from,peak.to)));
   if(peak.ram?.length){
     box.append(el('h3',tr('當時的壓縮記憶體'),'gapTop'));
     const rows=el('div');list(rows,peak.ram,null,'',4,false,null,swap);box.append(rows,el('small',tr('記憶體受壓縮，無法據此判定誰造成換出。')));
   }
   box.append(link(tr('查看同一天的系統紀錄 ›'),()=>go('power',null,null,new Date(peak.to-1).setHours(0,0,0,0))));
 }else if(!hit)box.append(el('p',tr('近 7 天沒有足夠的換出紀錄可供比較。')));
 mount($('swapHistory'),...box.childNodes);
}
function editField(key){
 go('settings');
 const input=form.elements[key];
 input.focus({preventScroll:true});input.select();input.scrollIntoView({block:'center',behavior:'instant'});
}

$('chooseFolder').onclick=()=>post('folder');
$('toFileLimit').onclick=()=>editField('big');
let logMode='events';
function eventLink(r){
 const t=new Date(r.t),point=t.setMinutes(0,0,0);
 return link(tr('查看當小時的磁碟寫入 ›'),()=>go('live',null,null,t.setHours(0,0,0,0),point));
}
function appendEvent(box,r){
 const panels=el('div',null,'logData');
 const memory=el('div'),io=el('div',null,'eventData');
 memory.append(el('h3',tr('程式記憶體用量')),el('small',tr('取樣 ')+clockStamp(r.observed)));
 const stats=el('div');list(stats,r.ram,null,tr('當時沒有可讀的記憶體資料。'),5,false,null,swap);memory.append(stats,el('small',tr('記憶體用量由系統估計，含壓縮記憶體。')));
 if(r.growth?.length&&r.span>0){
    const label=english?'Memory increase over '+duration(r.span):'取樣前 '+duration(r.span)+' 內的記憶體增量';
    memory.append(el('h3',label,'gapTop'));
    const growth=el('div');list(growth,r.growth,null,'',3,false,null,n=>'+'+swap(n));memory.append(growth);
 }
 io.append(el('h3',r.io?tr('磁碟寫入 · 取樣 ')+duration(r.io.to-r.io.from):tr('磁碟寫入')));
 if(r.io){
   const {from,to,internal,other,writers}=r.io;
   io.append(el('small',exactInterval(from,to)));
   const facts=el('div',null,'line gapTop');facts.append(el('span',tr('內建 SSD')),el('b',size(internal)));io.append(facts);
   if(other>0){const row=el('div',null,'line');row.append(el('span',tr('其他磁碟')),el('b',size(other)));io.append(row)}
   io.append(el('h3',tr('程式寫入 · 所有磁碟'),'gapTop'));
   const rows=el('div');list(rows,writers,null,tr('沒有可辨認的程式寫入。'),5);io.append(rows);
 }else io.append(el('p',tr('這筆警報沒有保留磁碟取樣。')));
 io.append(eventLink(r));
 panels.append(memory,io);
 box.append(panels,el('small',tr('RAM 用量和寫入量分開計算。單看 RAM 用量，無法判斷是哪個程式造成換出。'),'gapTop'));
}
function alerts(){
 const files=logMode==='files';
 group('logMode',[['events',tr('警報')],['files',tr('大檔紀錄')]],logMode,k=>{logMode=k;alerts()});
 $('largeFiles').hidden=!files;$('events').hidden=files;
 const count=(files?data.big:data.alerts).length;
 putText($('logCount'),count+(english&&count===1?' record':tr(' 筆')));
 putText($('watchNote'),data.folder?tr('監看位置　')+data.folder:data.big.length?tr('目前未監看資料夾。以下是先前的大檔紀錄。'):tr('尚未選擇監看資料夾。'));
 putText($('toFileLimit'),data.cfg.big?tr('大檔門檻 ')+data.cfg.big+' GB ›':tr('設定大檔門檻 ›'));
 const nodes=[];
 if(files){
   for(const r of data.big){
     const line=el('div',null,'row');line._key=r.path+'@'+r.t;
     line.append(symbol('folder'),el('small',clockStamp(r.t)),el('div',r.path,'grow wide'),el('strong',size(r.bytes)));nodes.push(line);
   }
   if(!nodes.length&&data.folder)nodes.push(el('div',tr('還沒有達到門檻的檔案。'),'empty'));
   mount($('fileList'),...nodes);return;
 }
 for(const [index,r] of data.alerts.entries()){
    const entry=el('article',null,'event');entry._key=r.key+'@'+r.t;
    const head=el('div',null,'line wrap'),swapEvent=r.key==='swap';
    head.append(el('b',tr('觸發時間 ')+clockStamp(r.t),'moment'));
    if(swapEvent)head.append(link(tr('調整紅燈門檻 ›'),()=>editField('red')));
    else if(['hour','day'].includes(r.key))head.append(eventLink(r));
    entry.append(head);
    const reason=el('div',null,'reason');
    reason.append(symbol(r.key==='file'||r.key==='growth'?'folder':swapEvent?'swap':r.key.startsWith('temp')?'temp':'bell'),el('h2',r.message));
    entry.append(reason);
    if(swapEvent){
      if(r.window>0)entry.append(el('small',exactInterval(r.t-r.window,r.t)+(r.limit?tr(' · 當時門檻 ')+r.limit+' MB':'')));
      if(r.ram){
        const d=el('details');d._key='event@'+entry._key;
        if(index===0)d.open=true;
        d.append(el('summary',tr('當時的 RAM 與磁碟寫入')));appendEvent(d,r);entry.append(d);
      }else entry.append(el('small',tr('沒有同時段的 RAM 取樣。')),eventLink(r));
    }else if(r.key==='hour' || r.key==='day'){
      const t=r.key==='hour'?r.t-3600000:+new Date(r.t).setHours(0,0,0,0);
      entry.append(el('small',exactInterval(t,r.t)+(r.coverage!=null?tr(' · 取樣 ')+duration(r.coverage):'')));
    }
    nodes.push(entry);
 }
 if(!nodes.length)nodes.push(el('div',tr('目前沒有警報。'),'empty'));
 mount($('alertList'),...nodes);
}
const fields=[['red',tr('紅燈門檻（60 秒換出量）'),'MB',8192],['hour',tr('近 1 小時寫入'),'GB'],['day',tr('今日凌晨起寫入'),'GB'],['temp',tr('SSD 溫度'),'°C',120],['wear',tr('SSD 耗損'),'%',100],['big',tr('單一檔案大小'),'GB'],['growth',tr('資料夾一小時增加量'),'GB'],['days',tr('保留天數'),tr('天'),365]];
const switches=[['background',tr('關閉視窗後繼續監測'),tr('關窗後繼續監測磁碟、記憶體與警報，選單列會顯示換出燈號。按 ⌘Q 可完全結束。')],['imports',tr('匯入 macOS 系統紀錄'),tr('讀取程式群組寫入量和記憶體統計。關閉後仍會保留已匯入的資料。')],['hints',tr('辨認內建磁碟上的檔案類別'),tr('只檢查寫入量較大的程序開著哪些檔案。這項功能只保留檔案類別，不記錄檔名。')],['notify',tr('顯示系統通知'),tr('同類通知每小時最多一次。關閉通知後，警報仍會逐次記錄。')]];
const form=$('preferences');
function init(){
 $('language').onchange=()=>{
   const draft={};
   if(edits)for(const i of form.elements)if(i.type==='number'&&i.name)draft[i.name]=i.value;
   post('language',{value:$('language').value,draft});
 };
 for(const [key,name,desc] of switches){
   const l=el('label',null,'field'),box=el('div',name,'grow'),i=el('input');
   l.append(symbol(({background:'life',imports:'calendar',hints:'search',notify:'bell'})[key]));i.type='checkbox';i.setAttribute('role','switch');i.name=key;
   box.append(el('small',desc));l.append(box,i);$('switches').append(l);
 }
 for(const [key,name,unit,max] of fields){
   const l=el('label',null,'field'),i=el('input'),whole=['red','days'].includes(key);
   i.name=key;i.type='number';i.step=whole?'1':'any';i.min=whole?1:0;i.max=max||100000;i.required=true;
   l.append(el('div',name,'grow'),i,el('span',unit,'unit'));const section={big:'fileLimits',growth:'fileLimits',days:'retention',red:'redSetting'};
   $(section[key]||'limits').append(l);
 }
 form.oninput=e=>{
   if(e.target.type==='number'){edits=true;$('save').disabled=false}
   $('feedback').hidden=true;
 };
 form.onchange=e=>{
   const input=e.target;
   if(input.type==='checkbox')post('config',{cfg:{[input.name]:input.checked}});
 };
 form.onsubmit=e=>{
   e.preventDefault();const cfg={};
   for(const i of form.elements)if(i.name&&i.type==='number')cfg[i.name]=i.valueAsNumber;
   edits=false;post('config',{cfg});
 };
}
function settingsPage(){
 $('language').value=data.language||'auto';
 putText($('recordLocation'),data.location||'');
 if(data.draft&&Object.keys(data.draft).length){
   for(const i of form.elements)if(i.type==='number'&&Object.hasOwn(data.draft,i.name))i.value=data.draft[i.name];
   edits=true;delete data.draft;
 }
 $('save').disabled=!edits&&!data.saveFailed;
 for(const i of form.elements)if(i.name&&(i.type==='checkbox'||!edits&&document.activeElement!==i)){
   if(i.type==='checkbox')i.checked=data.cfg[i.name];else i.value=data.cfg[i.name];
 }
 putText($('folderName'),data.folder||tr('尚未選擇資料夾'));$('unwatch').hidden=!data.folder;
 putText($('login'),data.login===1?tr('關閉'):data.login===2?tr('前往系統設定'):tr('開啟'));
 putText($('loginHint'),data.login===1?tr('已開啟'):data.login===2?tr('需要在「系統設定」中允許。'):tr('目前關閉'));
}
function draw(){
 if(page==='home')home();else if(page==='memory')memory();else if(page==='health')health();else if(page==='alerts')alerts();else if(page==='settings')settingsPage();else sources();
}
function render(m){
 if(pressed){heldModel=m;return}
 if(heldModel)heldModel=null;
 if((m.range.requestId||0)<visibleRequest&&!m.jump)return;
 data=m;paintLamp(m.lamp,true);
 $('toggle').disabled=false;const action=m.enabled?tr('暫停監測'):tr('繼續監測');
 if($('toggle').title!==action){$('toggle').title=action;$('toggle').setAttribute('aria-label',action);mount($('toggle'),symbol(m.enabled?'pause':'play'))}$('refresh').disabled=!m.enabled;
 putText($('status'),!m.enabled?tr('監測已暫停'):m.state==='missing'?tr('讀不到內建磁碟'):m.state==='ok'?(english?'RAM '+m.lamp.every+'s · Disk '+m.lamp.diskEvery+'s':'RAM '+m.lamp.every+' 秒 · 磁碟 '+m.lamp.diskEvery+' 秒'):tr('等待下一次取樣'));
 putText($('updated'),m.latest?tr('磁碟 ')+time(m.latest,true):tr('尚無取樣紀錄'));$('updated').title=tr('最近一次磁碟與程序取樣');
 putText($('device'),m.drives.length===1?m.drives[0].name:'');
 warnings(m);
 if(m.feedback){
   const notice=$('feedback');notice.hidden=false;putText(notice,m.feedback);
   clearTimeout(notice.timer);notice.timer=setTimeout(()=>notice.hidden=true,3200);
 }
 if(m.writer&&(m.writerSample||m.last))go('live',m.writer,m.writerSample||m.last);
 else if(m.jump)go(m.jump);else if(accept(m))draw();
}
function warnings(m){
 const errors=[];
 if(m.saveFailed)errors.push(tr('紀錄儲存失敗，請檢查剩餘空間和資料夾權限。'));
 if(m.enabled&&m.folder&&!m.watching)errors.push(tr('無法監看資料夾，請重新選擇。'));
 if(m.dropped)errors.push(stamp(m.dropped)+tr(' 有部分檔案變動未記錄。'));
 if(m.denied&&m.cfg.notify)errors.push(tr('請在「系統設定」的「通知」中，允許 Mac SSD Wear 傳送通知。'));
 if(m.alerts[0]&&m.t-m.alerts[0].t<300000&&page==='home')errors.push(tr('警報')+' · '+clockStamp(m.alerts[0].t)+'　'+m.alerts[0].message);
 $('warning').hidden=!errors.length;putText($('warning'),errors.join(' '));
}
for(const id of ['refresh','toggle','sync','login','folder','unwatch','clear'])$(id).onclick=()=>post(id);
for(const event of ['dragover','drop'])addEventListener(event,e=>e.preventDefault());
init();go('home');post('ready');
