'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createMonitor,day,hour,week,delta,settings,alertText}=require('../engine');
const G=1e9,H=3600000,t=+new Date(2024,5,3,12);
function init(state={},start=t){const f=createMonitor();f({type:'load',t:start,state});return f}
function sample(time,bytes,procs={},out=0,ext=0,health=null){
 return {type:'sample',t:time,drives:[{id:'a',bytes,name:'Test',health}],other:[{id:'e',bytes:ext}],procs,mem:{out}};
}
const q=(f,time,mode='live',scale='hour',at=null,custom=null)=>f({type:'query',mode,scale,at,t:time,custom}).view.range;
test('identity and monotonic counters',()=>{
 assert.equal(delta({a:5,b:3},{a:1,b:2}),5);
 for(const m of [{},{b:5},{a:1,b:2},{a:1,c:3},{a:undefined,b:3}])assert.equal(delta(m,{a:1,b:3}),null);
});
test('missing, reset and zero are distinct',()=>{
 const f=init();assert.equal(f({type:'sample',t,drives:[]}).view.state,'missing');
 assert.equal(f(sample(t+1000,50)).view.range.b,null);
 assert.equal(f(sample(t+2000,50)).view.range.b,0);
 assert.equal(f(sample(t+3000,1)).view.range.ms,1000);
});
test('external-only writer must never increment internal totals',()=>{
 const f=init();f(sample(t,100,{p:['Editor',40]}));
 const v=f(sample(t+5000,100,{p:['Editor',80]},10,90)).view.range;
 assert.equal(v.ext,90);assert.equal(v.b,0);assert.equal(v.pages,10);assert.deepEqual(v.apps,[['Editor',40]]);
});
test('split a measured interval over midnight and week without double counting',()=>{
 const a=day(t),f=init({},a-10000);assert.equal(a,week(t));f(sample(a-10000,0));
 f(sample(a+10000,4*G));
 for(const scale of ['hour','day','week'])assert.deepEqual(q(f,a+10000,'live',scale).bars.slice(-2).map(r=>[r.b,r.ms]),[[2*G,10000],[2*G,10000]]);
 assert.equal(q(f,a+10000,'live','date',null,day(a-1)).b,2*G);
});
test('skip pauses, clock reversal, sleep, restart and missing counters',()=>{
 const f=init();f(sample(t,0));f(sample(t+5000,100));
 f(sample(t+H,10000));f(sample(t+H-5,30000));
 for(const type of ['toggle','toggle','break'])f({type,t:t+H});
 f(sample(t+H+5000,50000));
 const change=f({type:'quit',t:t+H+6000}).save;
 const g=init({...change.meta,rows:change.rows},t+H+7000);
 assert.equal(g(sample(t+H+7000,99*G)).view.today.b,100);
});
test('child names, PID reuse, CLI born mid-interval, metadata, hostile names',()=>{
 const f=init();f({...sample(t,0,{'1-10':['A',5,'child'],'2-2':['B',100],'3-1':['__proto__',0]}),ticks:20});
 const v=f(sample(t+5000,10,{'1-10':['A',50,'child','parent',200,['db']],'2-18':['B',90],'3-1':['__proto__',2],'4-30':['A',3]})).view;
 assert.deepEqual(v.range.apps,[['A',48],['__proto__',2]]);
 assert.equal(v.range.parts[0].rel,'parent');assert.deepEqual(v.range.parts[0].hints,['db']);
 assert.equal(f({type:'snapshot',at:t,t:t+6000}).snapshot.b,10);
});
test('hour, day, temperature, warning, wear, opt-out and suppression',()=>{
 const f=init({cfg:{hour:1,day:1,notify:false}});f(sample(t,1));
 const p=sample(t+10000,2*G,{},0,0,{temp:75,used:90,warning:1});
 const a=f(p);assert.equal(a.view.alerts.length,5);assert.equal(a.notice,null);
 assert.equal(f({...p,t:t+20000}).view.alerts.length,5);
});
test('red alert includes observed memory and growth only for common identities',()=>{
 const f=init();f(sample(t,1,{a:['Tool',0,'Main','app',400]}));
 f({type:'red',t:t+12000,seconds:12,mib:500});
 const a=f({...sample(t+12001,100,{a:['Tool',0,'Main','app',600],b:['New',3,'App','app',800]}),capture:true});
 assert.deepEqual(a.view.alerts[0].growth,[['Tool',200]]);assert.deepEqual(a.view.alerts[0].ram[0],['New',800]);
});
test('system data is separate and imports are idempotent',()=>{
 const f=init();f(sample(t,10));f(sample(t+1000,11));
 const sys={t,start:t,end:t+1000,apps:{'com.apple.kernel_task':[400,400,t,t+1000],Editor:[10,10,t,t+1000]},pages:5};
 const p={type:'import',t:t+2000,rows:{[t]:sys}};
 f(p);f({type:'ack',ok:true,t:t+2000});assert.equal(f(p).save,undefined);
 const hist=q(f,t+2000,'power','month');
 assert.equal(hist.b,10);assert.equal(hist.kernel,400);assert.equal(hist.bars.length,7);
 assert.equal(q(f,t+2000).b,1);
 const cleared=f({type:'clear',t:t+2001});assert.equal(cleared.save.clear,true);
 assert.equal(f(p).view.hist.apps.length,0);
});
test('directory thresholds, duplicates, retention, clear',()=>{
 const f=init({folder:'/test',rows:{0:{t:0,b:5,ms:1000,apps:[]}}});
 const p={type:'files',t:t+5000,since:t,files:[['/test/a',3*G,t]]};
 const a=f(p);assert.equal(a.view.alerts.length,2);assert.equal(a.view.big.length,1);
 assert.equal(f(p).skip,true);assert.equal(a.save.rows[0],undefined);
 const c=f({type:'clear',t:t+6000}).save;
 assert.deepEqual([c.rows,c.meta.alerts,c.meta.big],[{},[],[]]);assert.equal(c.meta.folder,'/test');
});
test('checkpoints are incremental, retried on failure, including hidden operation',()=>{
 const f=init();f(sample(t,0));
 let v;for(let i=1;i<=60;i++){v=f({...sample(t+i*30000,i),hidden:true});if(i<60)assert.equal(v.save,undefined)}
 assert.equal(v.view,undefined);assert.equal(v.save.rows[t].b,60);
 f({type:'ack',t:t+H/2,ok:false});
 assert.equal(f(sample(t+H/2+1000,61)).save.rows[t].b,61);
 f({type:'ack',t:t+H/2+1000,ok:true});
 assert.deepEqual(f({type:'quit',t:t+H/2+2000}).save.rows,{});
});
test('reject corrupt data, invalid settings, and short histories for warranty estimates',()=>{
 assert.throws(()=>init({rows:{bad:{}}}));assert.equal(settings({red:0}).red,384);
 assert.equal(settings({days:0}).days,200);
 const rows={};
 for(let i=1;i<=3;i++)for(let j=0;j<24;j++){const a=day(t)-i*24*H+j*H;rows[a]={t:a,ms:H,b:G,apps:[]}}
 assert.equal(init({rows})(sample(t,0)).view.daily,24*G);
 for(const k of Object.keys(rows).slice(0,2))rows[k].ms=0;
 assert.equal(init({rows})(sample(t,0)).view.daily,null);
});
test('overview stays on the same disk and preserves partial days',()=>{
 const f=init();f(sample(t,300,{p:['Demo',0]},0,8));
 const v=f(sample(t+8000,900,{p:['Demo',5000]},5,123456)).view;
 assert.equal(v.today.b,600);assert.equal(v.diskDays.length,7);
 assert.deepEqual(v.diskDays.slice(-2).map(x=>[x.available,x.b,x.ms]),[[false,0,0],[true,600,8000]]);
 assert.equal(v.range.bars.at(-1).sources.Demo,5000);
 assert.equal(v.systemHours.at(-1).pages,null);
});
test('hourly and daily swap timeline distinguishes no data from no swap',()=>{
 const f=init(),rows={};
 for(let i=0;i<2;i++){
  const start=t-i*H;
  rows[start]={t:start,start,end:start+5000,pages:i?0:27,apps:{'com.apple.kernel_task':[30,30,start,start+5000],Example:[60,60,start,start+5000]}};
 }
 f({type:'import',rows,t:t+6000});
 const v=f({type:'query',mode:'power',requestId:12,scale:'seven',t:t+6001}).view;
 assert.equal(v.range.requestId,12);assert.equal(v.range.kernel,60);
 assert.deepEqual(v.systemHours.slice(-3).map(x=>x.pages),[null,0,27]);
 assert.equal(v.hist.bars.at(-1).pages,27);assert.equal(v.range.bars.at(-1).sources.Example,120);
 assert.equal(v.range.bars.at(-1).b,120);
 assert.equal(v.diskDays.at(-1).available,false);
});
test('changing a single switch must leave the numeric settings alone',()=>{
 const f=init({cfg:{days:120,red:640}});
 const c=f({type:'config',cfg:{hints:false},t}).view.cfg;
 assert.equal(c.days,120);assert.equal(c.red,640);assert.equal(c.hints,false);
 const d=f({type:'config',cfg:{red:512},t}).view.cfg;
 assert.equal(d.red,512);assert.equal(d.hints,false);
});
const dayMS=24*H;
function unit(key,used,written,hours=10,model='Sample',capacity=256*G){
 return {id:'disk-'+key,identity:key,name:model,capacity,bytes:30*G,
  health:used==null?undefined:{used,written,hours,temp:33,warning:0}};
}
test('first-use date and rated writes belong only to the selected device',()=>{
 const f=init(),a=unit('a',3,1e12),b=unit('b',12,2e12);
 f({type:'sample',t,drives:[a,b]});
 const cfg=f({type:'profile',id:a.id,date:'2022-01-01',tbw:240,t});
 assert.equal(cfg.view.drives[0].profile.tbw,240);
 assert.equal(cfg.view.drives[1].profile.tbw,0);
 const state={...cfg.save.meta,rows:cfg.save.rows};
 const g=init(state),r=g({type:'sample',t:t+100,drives:[b,a]}).view.drives;
 assert.equal(r[1].profile.date,'2022-01-01');
 assert.equal(r[0].profile.date,'');
 assert.equal(r[1].identity,undefined);
 for(const date of ['2500-01-01','2024-02-31','not-a-date']){
  assert.equal(g({type:'profile',id:a.id,t,date,tbw:222}).skip,true);
 }
 assert.equal(g({type:'profile',id:a.id,date:'',tbw:0,t}).view.drives[1].profile.tbw,0);
});
test('two same-model drives, missing identity, and absent health never borrow a forecast',()=>{
 const f=init({cfg:{tbw:900}});
 const a=unit('aaa',3,1e12),b={...a,id:'disk-2'},u=unit('z',null),v=unit('n',4,2e12);
 delete v.identity;
 const r=f({type:'sample',t,drives:[a,b,u,v]}).view.drives;
 assert.deepEqual(r.map(x=>x.stable),[false,false,true,false]);
 for(const d of r){assert.equal(d.years,null);assert.equal(d.profile.tbw,0)}
 assert.equal(r[2].points.length,0);
 assert.equal(f({type:'profile',id:v.id,t,date:'',tbw:320}).skip,true);
 assert.deepEqual(f({type:'sample',t:t+3000,drives:[]}).view.drives,[]);
});
test('forecast withheld until 30 days, 10 sampled dates and 2 percentage points',()=>{
 const f=init(),sampleDay=(i,wear)=>f({type:'sample',t:t+i*dayMS,drives:[unit('one',wear,(1000+i*10)*G,500+i)]}).view.drives[0];
 for(let i=0;i<30;i++)assert.equal(sampleDay(i,1).years,null);
 assert.equal(sampleDay(30,2).years,null);
 const x=sampleDay(40,3);
 assert.ok(Math.abs(x.years-97/2*40/365.2425)<1e-6);
 assert.equal(x.perDay,10*G);
 assert.equal(sampleDay(41,100).years,null);
 const g=init();for(const i of [0,1,2,3,4,6,7,8,40]){
  assert.equal(g({type:'sample',t:t+i*dayMS,drives:[unit('z',i,2e12+i*G)]}).view.drives[0].years,null);
 }
});
test('wear resets, regression of a drive counter or expiration cannot inherit old history',()=>{
 for(const d of [unit('a',2,5e12,100),unit('a',8,2e12,100),unit('a',8,5e12,40)]){
   const f=init();f({type:'sample',t,drives:[unit('a',6,3e12,90)]});
   f({type:'profile',t,date:'2021-01-01',tbw:300,id:'disk-a'});
   const a=f({type:'sample',t:t+dayMS,drives:[d]}).view.drives[0];
   assert.equal(a.points.length,1);assert.equal(a.profile.tbw,0);assert.equal(a.years,null);
 }
 const f=init({cfg:{days:2}});
 for(let i=0;i<10;i++)f({type:'sample',t:t+i*dayMS,drives:[unit('disk',5,5e12)]});
 assert.equal(f({type:'display',t:t+9*dayMS}).view.drives[0].points.length,2);
 assert.equal(f({type:'clear',t:t+9*dayMS}).view.drives[0].points.length,0);
});
test('a gap is never presented as a continuous interval',()=>{
 const f=init();f(sample(t,0));f(sample(t+10000,G));
 const a=f(sample(t+20000,G*2)).view;
 assert.equal(a.today.ms,20000);assert.equal(a.today.gaps,false);assert.equal(a.today.start,t);
 f(sample(t+H,4*G));const b=f(sample(t+H+5000,6*G)).view;
 assert.equal(b.today.ms,25000);assert.equal(b.today.b,4*G);assert.equal(b.today.gaps,true);
});
test('donut denominator contains all known writers but never the kernel or disk total',()=>{
 const f=init();const writers={'com.apple.kernel_task':[900,900,t,t+1000]};
 for(let i=1;i<=12;i++)writers['Test-'+i]=[i,i,t,t+1000];
 f(sample(t,5));f(sample(t+1000,55));
 const r=f({type:'import',t:t+2000,rows:{[t]:{t,start:t,end:t+1000,apps:writers}}}).view;
 assert.equal(r.hist.total,78);assert.equal(r.hist.kernel,900);assert.equal(r.hist.apps[0][1],12);assert.equal(r.today.b,50);
});

test('changing language relabels alerts without modifying stored history',()=>{
 const f=init({cfg:{notify:true}});
 const en=f({type:'red',t,seconds:60,mib:400,english:true});
 assert.match(en.notice,/400 MiB/);
 assert.match(en.view.alerts[0].message,/Heavy swap/);
 const zh=f({type:'display',t:t+30,english:false});
 assert.match(zh.view.alerts[0].message,/記憶體大量換出/);
 assert.equal(alertText('最近一小時寫入 3.42 GB',true),'Last hour: 3.42 GB written');
 assert.equal(alertText('Example Drive 耗損達 18%。',true),'Example Drive reached 18% wear.');
 const stored=f({type:'quit',t:t+100,english:true}).save.meta;
 assert.equal(stored.alerts[0].message,zh.view.alerts[0].message);
});
