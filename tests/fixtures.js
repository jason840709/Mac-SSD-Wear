'use strict';
// Fictional, deterministic app activity. QA bundles only. Never reads records
// or samples a user's machine. All dates are constructed in the local zone.
function makePreview(){
 const t=+new Date(2026,5,17,16,38,0),G=1e9,M=2**20,nowHour=hour(t),rows={};
 const example=(h,n)=>{
   const b=G*(.06+((n*37)%53)/100)*(n===3?9:1);
   const apps=[['Safari',b*.39],['Spotlight',b*.21],['Ollama',b*.16],['Notes',b*.08],['Finder',b*.02]];
   const os=Object.fromEntries(apps.map(([k,v])=>[k,[v*1.1,v*.22,h+60000,h+360000]]));
   os['com.apple.kernel_task']=[b*.61,b*.3,h+80000,h+220000];
   return {t:h,start:h,stop:h+H,ms:H,procMs:H,ems:H,ext:b*.05,b,apps,
       pages:n%11===1?1800:0,pms:H,detail:apps.map(([name,v])=>({name,exe:name,rel:'app',b:v,hints:['cache','db'],peak:v*.12,from:h+130000,to:h+135000})),
       sys:{t:h,start:h,end:h+H,apps:os,pages:n%17===1?6200:0,peakOut:n===1?6200:0,from:h,to:h+H,memory:[['Safari',300*M],['Notes',90*M]]}};
 };
 for(let n=1;n<8*24;n++)rows[nowHour-n*H]=example(nowHour-n*H,n);
 // Explicitly separated bins make a stale selection or date visibly wrong.
 for(const n of [9,18,33,59,111,167,187])rows[nowHour-n*24*H]=example(nowHour-n*24*H,n);
 const drive={id:'demo',name:'APPLE SSD AP0512Z',capacity:500000000000,bsd:'disk0',identity:'example',flash:{vendor:'SanDisk',bits:3}};
 const machine={model:'Mac16,10',chip:'Apple M4'};
 const mem={physical:24*2**30,inUse:15*2**30,anon:10*2**30,wired:3*2**30,compressed:2*2**30,used:1.25*2**30,allocated:4*2**30,pressure:1};
 const start=t-5*60000,boot=t-3*24*H-130000,trial=7;
 const hit=t-42*60000;
 const alert={t:hit,key:'swap',message:'',window:60000,limit:384,bytes:518*M,observed:hit+850,span:55000,
   ram:[['Safari',4*2**30],['Ollama',3160*M],['Notes',660*M]],growth:[['Ollama',410*M],['Safari',120*M]],
   io:{from:hit-59150,to:hit+850,internal:153e6,other:50e6,writers:[['Finder',44e6],['Notes',11e6],['Safari',4e6]]}};
 const state={version:2,cfg:{imports:true},rows,alerts:[alert,{t:hit-11*60000,key:'swap',message:'',window:59000,limit:384,bytes:450*M},
  {t:hit-2*H,key:'hour',message:'最近一小時，內建 SSD 記錄到的寫入量已達 10.40 GB。',coverage:3570000}],
  big:[{t:hit-3*H,path:'Demo/Example.mov',bytes:4.8*G}],
  wear:{'drive-example':Array.from({length:8},(_,i)=>({t:t-(9-i)*24*H,used:trial,written:112e12-(9-i)*18*G,hours:3900+i*8}))}};
 const packets=[];let bytes=27.2*G,pages=31000;
 for(let i=0;i<=60;i++){
  const clock=start+5000*i,increment=(i===11||i===47?24:i===24||i===53?15:2.5+Math.cos(i*.71)*2+(i%6)*.6)*1e6;
  bytes+=Math.round(increment);
  if(i===5||i===26||i===49)pages+=1000+i*22;
  const driveNow={...drive,bytes,health:{used:trial,warning:0,errors:0,spare:100,hours:3990,temp:36,time:t-65000,written:112e12}};
  const procs={};
  for(const [name,v,ram] of [['Safari',480000,4096],['Ollama',240000,3000],['Finder',185000,700],['Notes',96000,512],['Spotlight',13000,600]]){
     procs[name]=[name,i*v,name,'app',ram*M,['db','cache'],1];
  }
  packets.push({type:'sample',t:clock,drives:[driveNow],other:[{id:'external',bytes:i*90000}],system:{boot,machine,created:t-290*24*H,volume:494*G,available:206*G},mem:{...mem,out:pages},procs,hidden:true});
 }
 return {t,mem,state,packets};
}

