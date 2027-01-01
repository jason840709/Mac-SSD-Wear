'use strict';
// Labels describe a product family, never a unique computer. Source URLs
// are fixed at build time. No drive data or device identifier is sent out.
const driveEvidence=(()=>{
 const families=new Map();
 for(const [name,ids] of [
    ['MacBook Air 15″','Mac17,4 Mac16,13 Mac15,13 Mac14,15'],
    ['MacBook Air 13″','Mac17,3 Mac16,12 Mac15,12'],
    ['MacBook Air','Mac14,2 MacBookAir10,1'],
    ['MacBook Pro 14″','Mac18,1 Mac17,11 Mac17,13 Mac17,7 Mac17,9 Mac17,2 Mac16,1 Mac16,6 Mac16,8 Mac15,3 Mac15,6 Mac15,8 Mac15,10 Mac14,5 Mac14,9 MacBookPro18,3 MacBookPro18,4'],
    ['MacBook Pro 16″','Mac17,10 Mac17,12 Mac17,6 Mac17,8 Mac16,7 Mac16,5 Mac15,7 Mac15,9 Mac15,11 Mac14,6 Mac14,10 MacBookPro18,1 MacBookPro18,2'],
    ['MacBook Pro 13″','Mac14,7 MacBookPro17,1'],
    ['Mac mini','Mac18,5 Mac17,16 Mac16,10 Mac16,11 Mac14,3 Mac14,12 Macmini9,1'],
    ['Mac Studio','Mac17,14 Mac17,15 Mac16,9 Mac15,14 Mac14,13 Mac14,14 Mac13,1 Mac13,2'],
    ['iMac 24″','Mac18,4 Mac18,3 Mac16,3 Mac16,2 Mac15,5 Mac15,4 iMac21,1 iMac21,2'],
    ['Mac Pro','Mac14,8']
 ])for(const id of ids.split(' '))families.set(id,name);
 const references={
   samsung:'https://semiconductor.samsung.com/consumer-storage/support/warranty/',
   capacity:'https://eclecticlight.co/2026/02/26/how-long-will-my-macs-ssd-last/',
   airQ:'https://forum.donanimhaber.com/apple-m1-mac-ana-konu--145093090-274',
   airQ512:'https://www.v2ex.com/t/884172',
   baseZ:'https://blog.elvisiky.com/archives/vao0waLq',
   z1T:'https://github.com/henrygd/beszel/issues/1363',
   z2T:'https://rznotes.com/blog/mac-ssd-health-smartctl-swap/',
   m4Pro:'https://lab.omarchy-mac.org/results/reports/J6SpPSMckdE3naBBS7Fkauzg',
   m5Pro:'https://lab.omarchy-mac.org/results/reports/mDkvgiNUXBx1BJePvB6KZ1qz',
   m5:'https://lab.omarchy-mac.org/results/reports/mkptaDXi98KJgTMqAEzdbbW8',
   m3Air:'https://lab.omarchy-mac.org/results/reports/oH23G76o6U8LwdBrEjVvNEKg',
   m3Pro:'https://lab.omarchy-mac.org/reports/YWFmyBoq8iSva6gi4712kd1J',
   m2Air:'https://www.reddit.com/r/macbook/comments/1pc52zk/',
   m4Mini:'https://www.picklog.cc/blog/check-ssd-health-mac',
   nvme:'https://learn.microsoft.com/en-us/windows/win32/api/nvme/ns-nvme-nvme_health_info_log',
   endurance:'https://blog-us.kioxia.com/post/2025/12/10/enhancing-managed-flash-device-reliability-a-practical-guide',
   evidence:'https://eclecticlight.co/2022/12/05/how-to-estimate-an-ssds-working-life/'
 };
 // Published observations are snapshots, not manufacturer ratings. Only one
 // observation per report series. Do not fit a failure curve to these points.
 const snapshots=[
  {machine:'MacBook Air',chip:'M1',gb:256,ssd:'AP0256Q',tb:97.8,percent:5,source:'airQ',label:'DonanımHaber'},
  {machine:'MacBook Air',chip:'M1',gb:512,ssd:'AP0512Q',tb:0.502,percent:0,source:'airQ512',label:'V2EX'},
  {gb:256,ssd:'AP0256Z',tb:8.04,percent:0,source:'baseZ',label:'Euler'},
  {gb:1024,ssd:'AP1024Z',tb:102,percent:4,source:'z1T',label:'Beszel #1363'},
  {gb:2048,ssd:'AP2048Z',tb:20.2,percent:0,source:'z2T',label:'RZ Notes'},
  {machine:'MacBook Pro 14″',chip:'M4',gb:1024,ssd:'AP1024Z',tb:54,percent:2,source:'m4Pro',label:'Omarchy Mac Lab'},
  {machine:'MacBook Pro 14″',chip:'M5 Pro',gb:1024,ssd:'AP1024Z',tb:20,percent:1,source:'m5Pro',label:'Omarchy Mac Lab'},
  {machine:'MacBook Pro 14″',chip:'M5',gb:1024,ssd:'AP1024Z',tb:137,percent:6,source:'m5',label:'Omarchy Mac Lab'},
  {machine:'MacBook Air 13″',chip:'M3',gb:512,ssd:'AP0512Z',tb:13,percent:0,source:'m3Air',label:'Omarchy Mac Lab'},
  {machine:'MacBook Pro 14″',chip:'M3 Pro',gb:512,ssd:'AP0512Z',tb:56,percent:2,source:'m3Pro',label:'Omarchy Mac Lab'},
  {machine:'MacBook Air',chip:'M2',gb:512,ssd:'AP0512Z',tb:686,percent:22,source:'m2Air',label:'r/macbook'},
  {machine:'Mac mini',chip:'M4',gb:512,ssd:'AP0512Z',tb:96.5,percent:6,source:'m4Mini',label:'Picklog'}
 ];
 function match(d,system){
   const computer=system?.machine||{};
   const model=families.get(computer.model)||computer.model||'';
   const chip=(computer.chip||'').replace(/^Apple /,'');
   const ssd=(d.name||'').trim().toUpperCase().match(/^APPLE SSD (AP(\d{4,5})[A-Z]?)$/);
   // The model code gives a nominal size, not the formatted volume size.
   // Reject unrecognised combinations instead of inferring capacity from RAM
   // or from the user's free space.
   const size=Number(ssd?.[2]),bytes=size>=1024?size/1024*1e12:size*1e9;
   const gb=[128,256,512,1024,2048,4096,8192,16384].includes(size)&&
     d.capacity>=bytes*.88&&d.capacity<=bytes*1.06?size:null;
   const matches=gb?snapshots.filter(x=>x.gb===gb&&x.ssd===ssd[1]).map(x=>({...x,same:x.machine===model&&x.chip===chip})).sort((a,b)=>Number(b.same)-Number(a.same)):[];
   return {model,chip,gb,matches};
 }
 function forecast(d,points){
   const a=d.health,first=points[0],last=points.at(-1);
   const elapsed=last&&first?Math.max(0,(last.t-first.t)/86400000):0;
   const days=new Set(points.map(r=>new Date(r.t).toDateString())).size;
   const change=last&&first?last.used-first.used:0;
   let years=null,scenario=null;
   const present=!!a&&Number.isFinite(a.used)&&a.used>=0&&a.used<100;
   const trend=present&&elapsed>=30&&days>=10&&change>=2&&last.used===a.used;
   if(trend)years=(100-last.used)*elapsed/change/365.2425;
   // What-if calculation. A one-point change in the input is a sensitivity
   // test, not a claim about rounding, failure probability or confidence.
   if(present&&a.used>=2&&a.written>0&&Number.isFinite(a.written)){
     const perPoint=a.written/a.used;
     scenario={total:100*perPoint,higher:100*a.written/(a.used+1),remaining:(100-a.used)*perPoint};
   }
   return {years,scenario,days,elapsed,change};
 }
 // Only allow documented retail products with a matching capacity. No OEM
 // or supplier inference. Keep manual values distinct from verified ratings.
 function endurance(d,hardware,estimates,manual){
   const name=(d.name||'').trim().replace(/\s+/g,' ');
   const samsung=/^Samsung SSD (?:970 EVO(?: Plus)?|980 PRO) (250GB|500GB|1TB|2TB)$/i.exec(name);
   if(samsung){
     const gb={'250GB':250,'500GB':500,'1TB':1000,'2TB':2000}[samsung[1].toUpperCase()];
     if(Math.abs(d.capacity/1e9-gb)<gb*.02)return {kind:'rated',tb:gb*.6,source:'samsung'};
   }
   if(Number.isFinite(manual)&&manual>0)return {kind:'manual',tb:manual};
   if(estimates.scenario)return {kind:'smart',tb:estimates.scenario.total/1e12};
   if(d.health?.used>=100)return null;
   const projections=hardware.matches.filter(v=>v.percent>=2&&v.percent<100&&v.tb>0)
     .map(v=>100*v.tb/v.percent).sort((a,b)=>a-b);
   const n=projections.length;
   if(n)return {kind:'peers',tb:(projections[(n-1)>>1]+projections[n>>1])/2,count:n};
   if(/^APPLE SSD /i.test(name)&&Number.isFinite(d.capacity)&&d.capacity>0)
     return {kind:'capacity',tb:3000*d.capacity/1e12,source:'capacity'};
   return null;
 }
 return {match,forecast,endurance,reference:key=>typeof key==='string'&&Object.hasOwn(references,key)?references[key]:null};
})();
function driveSourceLink(key){return driveEvidence.reference(key)}
if(typeof module!=='undefined')module.exports=driveEvidence;
