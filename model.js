export const SHADOWS=[5,10,15,20,25,30,40,50,60,70];
export const COLORS=['#53d4a0','#67a8f3','#e5bd69','#b794f4','#f08486'];
export const PRACTICAL=[18,30,50,60,70];
export const DEFAULTS={
 fortis:{id:'fortis',name:'PSE Fortis 33 EC2',type:'compound',owner:'Archer 1',details:'2023 · 33″ ATA · charcoal · right hand',weight:55,draw:28.5,arrow:'Easton 6.5 Bowhunter 340 · 28″ · 125 gr points',mass:437,notes:'Bow and arrow specifications from equipment specifications. Measured housing diameter 50 mm. Arrow mass, velocity, drag, peep height and sight radius are estimates.',speed:260,loss:10,lossDistance:70,offset:9,radius:80,housing:50,pins:[...PRACTICAL],source:'Estimated',records:[]},
 korean:{id:'korean',name:'White Feather Forever Carbon',type:'traditional',owner:'Archer 1',details:'53″ Korean-style bow · 30 lb marked',weight:30,draw:null,arrow:'Feather-fletched carbon arrows · final specification to verify',mass:null,notes:'Marked bow weight; actual draw weight, arrow mass and anchor geometry have not been measured.',speed:165,loss:10,lossDistance:30,offset:4,radius:75,housing:45,pins:[],source:'Estimated',records:[]},
 barebow:{id:'barebow',name:'Elezo ILF Barebow',type:'barebow',owner:'Archer 2',details:'68″ ILF setup · Bicaster Hover rest',weight:null,draw:null,arrow:'Inherited barebow arrows · specifications to verify',mass:null,notes:'Actual draw weight and fit for the archer remain to be measured. Earlier 26 lb limb estimate is not confirmed.',speed:160,loss:10,lossDistance:30,offset:5,radius:75,housing:45,pins:[],source:'Estimated',records:[]}
};
export const clone=x=>JSON.parse(JSON.stringify(x));
export function model(p){
 const v=p.speed*0.3048,k=-Math.log(1-p.loss/100)/p.lossDistance,h=p.offset/100,L=p.radius/100;
 const drop=x=>Math.abs(k)<1e-10?9.81*x*x/(2*v*v):9.81/(4*k*k*v*v)*(Math.expm1(2*k*x)-2*k*x);
 const slope=d=>(h+drop(d))/d;
 const error=(x,d)=>100*(-h+slope(d)*x-drop(x));
 const aim=(x,a)=>a==='tip'?100*(-h+h*x/L-drop(x)):-100*drop(x);
 return {drop,slope,error,aim,position:(d,ref)=>1000*L*(slope(d)-slope(ref)),best:(x,ds)=>Math.min(...ds.map(d=>Math.abs(error(x,d))))};
}
export function distances(max,step=.25){return Array.from({length:Math.round(max/step)+1},(_,i)=>i*step)}
export function worst(p,max,ds){const m=model(p);return Math.max(...distances(max).map(x=>m.best(x,ds)))}
export function pinLayout(p){
 const m=model(p),ref=p.pins[0]; const pins=p.pins.map((d,i)=>({d,i,c:COLORS[i],mm:m.position(d,ref)}));
 const ghosts=SHADOWS.map(d=>({d,mm:m.position(d,ref)}));
 const min=Math.min(...pins.map(z=>z.mm)),max=Math.max(...pins.map(z=>z.mm));
 return {pins,ghosts,span:max-min,mid:(min+max)/2};
}
export function optimize(p,M,{lock18=true,lockEnd=true,fitHousing=true}={}){
 const m=model(p),q=m.slope,h=p.offset;
 const candidates=Array.from({length:M-4},(_,i)=>({d:i+5,q:q(i+5)})).sort((a,b)=>a.q-b.q);
 const locked=candidates.filter(c=>(lock18&&c.d===18)||(lockEnd&&c.d===M));
 const xs=distances(M).slice(1);
 const cap=fitHousing?p.housing/(10*p.radius):Infinity;
 const windows=candidates.map((c,i)=>candidates.slice(i).filter(z=>z.q-c.q<=cap+1e-10)).filter(w=>w.length>=5&&locked.every(c=>w.some(z=>z.d===c.d)));
 if(!windows.length)return null;
 function solve(e1,e2){
  if(e1<h)return null;
  const intervals=xs.map(x=>({lo:q(x)-(x<5?e1:e2)/(100*x),hi:q(x)+(x<5?e1:e2)/(100*x)})).filter(a=>!locked.some(c=>c.q>=a.lo-1e-10&&c.q<=a.hi+1e-10)).sort((a,b)=>a.hi-b.hi);
  for(const w of windows){
   const picked=[...locked];let last=-Infinity,ok=true;
   for(const a of intervals){
    if(last>=a.lo-1e-10&&last<=a.hi+1e-10)continue;
    let l=0,r=w.length-1,idx=-1;
    while(l<=r){const i=Math.floor((l+r)/2);if(w[i].q<=a.hi+1e-10){idx=i;l=i+1;}else r=i-1;}
    if(idx<0||w[idx].q<a.lo-1e-10){ok=false;break}
    const c=w[idx];if(!picked.some(z=>z.d===c.d))picked.push(c);
    last=c.q;if(picked.length>5){ok=false;break}
   }
   if(ok)return {picked,w};
  }
  return null;
 }
 let lo=0,hi=10000;
 for(let i=0;i<27;i++){const mid=(lo+hi)/2;if(solve(mid,mid))hi=mid;else lo=mid;}
 let first=hi+.0001,second=first;
 if(first<=h+.01){lo=0;hi=first;for(let i=0;i<22;i++){let mid=(lo+hi)/2;if(solve(first,mid))hi=mid;else lo=mid;}second=hi+.0001}
 const fitted=solve(first,second);if(!fitted)return null;
 const picked=[...fitted.picked];
 while(picked.length<5){
  let best=null,score=Infinity;
  for(const c of fitted.w.filter(z=>!picked.some(a=>a.d===z.d))){
   const ds=[...picked,c].map(z=>z.d),e=Math.max(...xs.filter(x=>x>=5).map(x=>m.best(x,ds)));
   if(e<score){score=e;best=c}
  }
  if(!best)return null;picked.push(best);
 }
 const pins=picked.map(c=>c.d).sort((a,b)=>a-b);
 return {pins,prior:[...p.pins],before:worst(p,M,p.pins),after:worst(p,M,pins),max:M};
}
export function prediction(p,r){const m=model(p);return p.type==='compound'?m.error(r.distance,r.reference):m.aim(r.distance,r.reference)}
export function fitCalibration(p,{fitLoss=false}={}){
 const rs=p.records.filter(r=>Number.isFinite(r.error)&&r.distance>0);
 const unique=new Set(rs.map(r=>r.distance)).size;
 if(rs.length<3||unique<3)return {error:'Record group centres at three or more distinct distances before fitting.'};
 if(p.type==='compound'&&rs.every(r=>Math.abs(r.distance-r.reference)<.01))return {error:'Records taken exactly at their calibrated pin distances cannot identify trajectory parameters.'};
 const rmse=(speed,loss)=>{const a={...p,speed,loss};return Math.sqrt(rs.reduce((s,r)=>s+(prediction(a,r)-r.error)**2,0)/rs.length)};
 let best={speed:p.speed,loss:p.loss,rmse:rmse(p.speed,p.loss)};
 const baseline=best.rmse;
 const tryFit=(speed,loss)=>{let e=rmse(speed,loss);if(e<best.rmse)best={speed,loss,rmse:e}};
 for(let s=100;s<=360;s+=5){if(fitLoss){for(let l=0;l<=30;l+=2)tryFit(s,l)}else tryFit(s,p.loss)}
 let centre={...best};for(let s=Math.max(100,centre.speed-5);s<=Math.min(360,centre.speed+5);s+=.5){if(fitLoss){for(let l=Math.max(0,centre.loss-2);l<=Math.min(30,centre.loss+2);l+=.25)tryFit(s,l)}else tryFit(s,p.loss)}
 return {...best,baseline,count:rs.length,fitLoss};
}
