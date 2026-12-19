import {DEFAULTS,clone,SHADOWS,COLORS,PRACTICAL,model,distances,worst,pinLayout,optimize,prediction,fitCalibration} from './model.js?v=1.2';
const $=id=>document.getElementById(id);
const KEY='arclab-workspace-v1';
const safe=(x)=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(n,d=1)=>Number(n).toFixed(d);
const signed=(n,d=1)=>Math.abs(n)<.05?'0.0':(n>0?'+':'')+num(n,d);
const bowIcon=type=>type==='compound'?'<svg viewBox="0 0 32 32"><circle cx="23" cy="5" r="3.7"/><circle cx="23" cy="27" r="3.7"/><path d="M20 5C5 8 8 14 12 16C8 18 5 24 20 27M23 9v14M13 16h10"/></svg>':'<svg viewBox="0 0 32 32"><path d="M23 3C10 7 7 13 13 16C7 19 10 25 23 29M23 3v26M13 16h10"/></svg>';
let workspace={profiles:clone(DEFAULTS),active:'fortis',mode:'outdoor',distance:50,focus:'all',aim:'direct',locks:{lock18:true,lockEnd:true,fitHousing:true}};
try{let stored=JSON.parse(localStorage.getItem(KEY));if(stored&&stored.profiles&&stored.profiles.fortis&&stored.profiles.korean&&stored.profiles.barebow){workspace={...workspace,...stored,profiles:Object.fromEntries(Object.keys(DEFAULTS).map(id=>[id,{...DEFAULTS[id],...stored.profiles[id]}]))}}}catch{}
// Migrate legacy defaults once per device. Keep user edits and calibration logs.
if (!workspace.fortisGeometryVersion) {
 const p=workspace.profiles.fortis;
 if(p.housing===45) p.housing=DEFAULTS.fortis.housing;
 if(p.offset===6) p.offset=DEFAULTS.fortis.offset;
 workspace.fortisGeometryVersion=1;
}
if(!workspace.profiles[workspace.active])workspace.active='fortis';
let comparison=null,fitResult=null,editRecord=null,activeTab='workbench';
const bow=()=>workspace.profiles[workspace.active];
const maxD=()=>workspace.mode==='indoor'?30:70;
const step=()=>workspace.mode==='indoor'?5:10;
function save(){
 try{localStorage.setItem(KEY,JSON.stringify(workspace));$('saveStatus').innerHTML='<i></i> Saved locally'}
 catch{$('saveStatus').textContent='Local saving unavailable'}
}
function setProfile(id){workspace.active=id;comparison=null;fitResult=null;editRecord=null;workspace.focus=workspace.mode==='indoor'?'near':'all';save();renderAll()}
function controlDefinitions(p){return [
 {key:'speed',name:'Launch speed',unit:'fps',min:100,max:360,step:1},
 {key:'loss',name:'Velocity loss',unit:'%',min:0,max:30,step:.5},
 {key:'lossDistance',name:'Loss reference distance',unit:'m',min:10,max:100,step:1},
 {key:'offset',name:p.type==='compound'?'Peep height above arrow':'Eye-to-arrow offset',unit:'cm',min:0,max:12,step:.5},
 {key:'radius',name:p.type==='compound'?'Peep-to-pin distance':'Eye-to-tip distance',unit:'cm',min:40,max:110,step:1},
 ...(p.type==='compound'?[{key:'housing',name:'Inside housing diameter',unit:'mm',min:25,max:75,step:1}]:[])
]}
function renderProfiles(){
 $('profileBar').innerHTML=Object.values(workspace.profiles).map(p=>'<button class="profile-card '+(p.id===workspace.active?'active':'')+'" data-profile="'+p.id+'" aria-pressed="'+(p.id===workspace.active)+'"><span class="profile-icon">'+bowIcon(p.type)+'</span><span><span class="profile-title">'+safe(p.name)+'</span><span class="profile-meta">'+safe(p.owner)+' · '+safe(p.type==='compound'?'Compound':p.type==='traditional'?'Korean traditional':'Barebow')+(p.weight?' · '+p.weight+' lb':'')+'</span></span></button>').join('');
 $('profileBar').querySelectorAll('[data-profile]').forEach(x=>x.onclick=()=>setProfile(x.dataset.profile));
}
function renderControls(){
 const p=bow(),base=DEFAULTS[p.id];
 $('activeName').textContent=p.name;
 $('sourceTag').textContent=p.source;
 $('sourceTag').classList.toggle('warn',p.source==='Estimated');
 $('equipment').textContent=p.details+(p.weight?' · '+p.weight+' lb':' · poundage unmeasured')+(p.draw?' · '+p.draw+'″ draw':'')+'\n'+p.arrow;
 $('modelControls').innerHTML=controlDefinitions(p).map(c=>'<div class="control-group"><label class="control-label" for="model-'+c.key+'">'+c.name+'<span class="control-value" id="value-'+c.key+'">'+num(p[c.key],p[c.key]%1?1:0)+' '+c.unit+'</span></label><input id="model-'+c.key+'" aria-label="'+c.name+'" type="range" min="'+c.min+'" max="'+c.max+'" step="'+c.step+'" value="'+p[c.key]+'"><span class="control-default">Default '+base[c.key]+' '+c.unit+'</span></div>').join('');
 for(const c of controlDefinitions(p))$('model-'+c.key).oninput=e=>{p[c.key]=Number(e.target.value);if(c.key==='speed')p.source='Manual';$('value-'+c.key).textContent=num(p[c.key],p[c.key]%1?1:0)+' '+c.unit;$('sourceTag').textContent=p.source;$('sourceTag').classList.toggle('warn',p.source==='Estimated');comparison=null;fitResult=null;save();renderOutput();renderOptimizer()};
 $('pinsPanel').hidden=p.type!=='compound';$('optimizerPanel').hidden=p.type!=='compound';
 renderPinInputs();renderOptimizer();
}
function renderPinInputs(){
 const p=bow();if(p.type!=='compound')return;
 $('pinInputs').innerHTML=p.pins.map((d,i)=>'<label><span class="pin-dot" style="background:'+COLORS[i]+'"></span>Pin '+(i+1)+'<select aria-label="Pin '+(i+1)+' distance" data-pin="'+i+'">'+Array.from({length:96},(_,k)=>k+5).filter(x=>(i===0||x>p.pins[i-1])&&(i===4||x<p.pins[i+1])).map(x=>'<option value="'+x+'" '+(x===d?'selected':'')+'>'+x+'</option>').join('')+'</select></label>').join('');
 $('pinInputs').querySelectorAll('select').forEach(el=>el.onchange=()=>{p.pins[Number(el.dataset.pin)]=Number(el.value);comparison=null;save();renderPinInputs();renderOutput();renderOptimizer()});
}
function renderOptimizer(){
 $('lock18').checked=workspace.locks.lock18;$('lockEnd').checked=workspace.locks.lockEnd;$('fitHousing').checked=workspace.locks.fitHousing;
 $('lockEndM').textContent='('+maxD()+' m)';$('optimizeBtn').textContent='Optimize 0–'+maxD()+' m';
 if(bow().type!=='compound')return;
 if(comparison?.error){$('optimizerResult').innerHTML='<p class="warning small">'+safe(comparison.error)+'</p>';return}
 if(comparison){let gain=100*(1-comparison.after/comparison.before);$('optimizerResult').innerHTML='<div class="result-box"><div><span>Before</span><strong>'+num(comparison.before)+' cm</strong></div><div><span>After</span><strong class="positive">'+num(comparison.after)+' cm</strong></div><div><span>Reduction</span><strong class="'+(gain>=0?'positive':'warning')+'">'+num(gain,0)+'%</strong></div></div><p class="small muted" style="margin-top:8px">Previous: '+comparison.prior.join(' / ')+' m</p>'}
 else $('optimizerResult').innerHTML='<span class="muted small">Current maximum error</span><div style="font-size:1.38rem;font-weight:650">'+num(worst(bow(),maxD(),bow().pins))+' cm</div>';
}
function setRange(mode){workspace.mode=mode;workspace.focus=mode==='indoor'?'near':'all';workspace.distance=Math.min(maxD(),Math.round(workspace.distance/step())*step());comparison=null;save();renderOutput();renderOptimizer()}
function niceStep(rough){let mag=10**Math.floor(Math.log10(Math.max(rough,.01)));return [1,2,2.5,5,10].find(n=>n*mag>=rough)*mag}
function renderOutput(){
 const p=bow(),isCompound=p.type==='compound',M=maxD(),S=step(),x=workspace.distance;
 $('rangeMode').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.range===workspace.mode));
 $('focusControl').hidden=!isCompound;$('aimControl').hidden=isCompound;
 $('focusControl').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.focus===workspace.focus));
 $('aimControl').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.aim===workspace.aim));
 $('rangeHint').textContent=isCompound?'Signed vertical impact error':'Estimated impact relative to aim';
 $('distance').max=M;$('distance').step=S;$('distance').value=x;$('distanceValue').textContent=x+' m';
 $('rangeTicks').innerHTML=Array.from({length:M/S+1},(_,i)=>'<span>'+i*S+' m</span>').join('');
 const m=model(p),series=isCompound?p.pins.map((d,i)=>({name:d+' m pin',c:COLORS[i],f:x=>m.error(x,d)})).filter((s,i)=>workspace.focus!=='near'||i<2):[{name:'Direct alignment',c:COLORS[1],f:x=>m.aim(x,'direct')},{name:'Tip on target',c:COLORS[0],f:x=>m.aim(x,'tip')}].filter((s,i)=>workspace.aim==='both'||(workspace.aim==='direct'?i===0:i===1));
 renderChart(series,M,S,x);renderImpact(series,x);
 $('sightPanel').hidden=!isCompound;$('envelopePanel').hidden=!isCompound;$('traditionalPanel').hidden=isCompound;
 $('sightPanel').parentElement.hidden=!isCompound;
 if(isCompound){renderSight(p);renderEnvelope(p,M,S,x)}else renderAimDiagram(p);
}
function renderChart(series,M,S,selected){
 const xs=distances(M,.25),all=series.flatMap(s=>xs.map(s.f));let min=Math.min(0,...all),max=Math.max(0,...all),spacing=niceStep((max-min)/5||1);
 min=Math.floor(min/spacing)*spacing;max=Math.max(spacing,Math.ceil(max/spacing)*spacing);
 const W=700,H=330,X0=65,X1=682,Y0=18,Y1=286,sx=x=>X0+x/M*(X1-X0),sy=y=>Y0+(max-y)/(max-min)*(Y1-Y0);
 let svg='<svg id="trajectorySvg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Arrow trajectory curves and vertical impact error"><rect x="'+X0+'" y="'+Y0+'" width="'+(X1-X0)+'" height="'+(sy(0)-Y0)+'" fill="#53d4a0" opacity=".045"/><rect x="'+X0+'" y="'+sy(0)+'" width="'+(X1-X0)+'" height="'+(Y1-sy(0))+'" fill="#f08486" opacity=".045"/>';
 for(let y=min;y<=max+spacing*.01;y+=spacing){svg+='<line x1="'+X0+'" x2="'+X1+'" y1="'+sy(y)+'" y2="'+sy(y)+'" stroke="'+(Math.abs(y)<1e-8?'#859c9b':'#35474b')+'" stroke-width="'+(Math.abs(y)<1e-8?1.4:.7)+'"/><text x="'+(X0-8)+'" y="'+(sy(y)+4)+'" text-anchor="end" class="axis-text">'+(y>0?'+':'')+Number(y.toFixed(1))+'</text>'}
 for(let d=0;d<=M;d+=S){svg+='<line x1="'+sx(d)+'" x2="'+sx(d)+'" y1="'+Y0+'" y2="'+Y1+'" stroke="#35474b" stroke-width=".7"/><text x="'+sx(d)+'" y="306" text-anchor="middle" class="axis-text">'+d+'</text>'}
 svg+='<text x="15" y="155" transform="rotate(-90 15 155)" text-anchor="middle" class="axis-text">Impact error (cm)</text><text x="372" y="326" text-anchor="middle" class="axis-text">Distance (m)</text><text x="72" y="12" class="chart-label">Above (+) / below (−)</text>';
 for(let s of series){svg+='<polyline points="'+xs.map(x=>sx(x).toFixed(2)+','+sy(s.f(x)).toFixed(2)).join(' ')+'" fill="none" stroke="'+s.c+'" stroke-width="2.6" stroke-linejoin="round"/>';for(let x=0;x<=M;x+=S)svg+='<circle cx="'+sx(x)+'" cy="'+sy(s.f(x))+'" r="2.4" fill="'+s.c+'"/>'}
 svg+='<line x1="'+sx(selected)+'" x2="'+sx(selected)+'" y1="'+Y0+'" y2="'+Y1+'" stroke="#dcebe6" stroke-width="1.2" stroke-dasharray="4 4" opacity=".8"/>';
 for(let s of series)svg+='<circle cx="'+sx(selected)+'" cy="'+sy(s.f(selected))+'" r="5" fill="'+s.c+'" stroke="#172226" stroke-width="1.5"/>';
 $('trajectoryChart').innerHTML=svg+'</svg>';
 $('trajectorySvg').addEventListener('click',e=>{const box=e.currentTarget.getBoundingClientRect();const x=(e.clientX-box.left)*W/box.width;workspace.distance=Math.max(0,Math.min(M,Math.round((x-X0)/(X1-X0)*M/S)*S));save();renderOutput()});
}
function renderImpact(series,x){
 const vals=series.map(s=>s.f(x)),scale=Math.max(1,...vals.map(Math.abs));
 $('impactRows').innerHTML=series.map((s,i)=>{let y=vals[i],w=50*Math.abs(y)/scale;return '<div class="impact-row"><span class="impact-label"><i class="pin-dot" style="background:'+s.c+'"></i>'+safe(s.name)+'</span><div class="impact-track"><div class="impact-fill" style="background:'+s.c+';left:'+(50+(y<0?-w:0))+'%;width:'+w+'%"></div></div><span class="impact-value '+(Math.abs(y)<.05?'positive':y<0?'negative':'')+'">'+signed(y)+' cm</span></div>'}).join('');
}
function renderSight(p){
 const layout=pinLayout(p),pins=[...layout.pins].sort((a,b)=>a.mm-b.mm),selected=workspace.distance;
 const ghosts=[...layout.ghosts];
 if(selected>0&&!ghosts.some(z=>z.d===selected))ghosts.push({d:selected,mm:model(p).position(selected,p.pins[0])});
 ghosts.sort((a,b)=>a.mm-b.mm||a.d-b.d);
 const extent=Math.max(p.housing/2,...[...pins,...ghosts].map(z=>Math.abs(z.mm-layout.mid))),scale=131/extent,R=p.housing*scale/2,py=z=>165+(z.mm-layout.mid)*scale,edge=z=>Math.sqrt(Math.max(0,R*R-(py(z)-165)**2));
 // Each label stays precisely on its reference line. Stagger horizontally when traces cluster.
 const lanes=[],marks=ghosts.map(z=>{const y=py(z),ex=270+Math.max(edge(z),12);let lane=lanes.findIndex(last=>y-last>=17);if(lane===-1)lane=lanes.length;lanes[lane]=y;return {...z,y,ex,lx:313+lane*42,active:z.d===selected}});
 const W=Math.max(560,313+Math.max(0,lanes.length-1)*42+25),highlight='#c5f78b';
 let svg='<svg viewBox="0 0 '+W+' 340" role="img" aria-label="Physical sight pins at left and directly labelled shadow distance traces at right; '+(selected>0?'target '+selected+' metres highlighted':'zero metres has no sight reference')+'"><text x="58" y="16" text-anchor="middle" class="chart-label">Physical pins</text><text x="'+(W-72)+'" y="16" text-anchor="middle" class="chart-label">Shadow traces</text><circle cx="270" cy="165" r="'+(R+6)+'" fill="#364448" stroke="#71878a" stroke-width="1.5"/><circle cx="270" cy="165" r="'+R+'" fill="#111a1e" stroke="#7b898c" stroke-width="1.3"/><circle cx="270" cy="165" r="'+(R-4)+'" fill="none" stroke="#647879" opacity=".55"/><circle cx="270" cy="165" r="'+(R*.66)+'" stroke="#647879" opacity=".15" fill="none"/>';
 for(const z of marks){let end=Math.max(z.ex,z.lx+19);svg+='<line x1="276" x2="'+end+'" y1="'+z.y+'" y2="'+z.y+'" stroke="#adbdbd" stroke-width="1.25" stroke-dasharray="4 4" opacity=".55"/><circle cx="276" cy="'+z.y+'" r="2.6" fill="none" stroke="#b3c2c2" stroke-width="1" opacity=".7"/>'}
 for(let i=0;i<pins.length;i++){let z=pins[i],y=py(z),ex=270-Math.max(edge(z),12),ly=59+i*53;svg+='<path d="M112 '+ly+' H124 L'+ex+' '+y+'" stroke="'+z.c+'" fill="none" stroke-width="1" opacity=".85"/><line x1="'+ex+'" x2="263" y1="'+y+'" y2="'+y+'" stroke="#a8b8b9" stroke-width="2.7"/><circle cx="270" cy="'+y+'" r="4.3" fill="'+z.c+'"/><text x="96" y="'+(ly+5)+'" font-size="16" text-anchor="end" font-weight="650" fill="#e8f0ed">'+z.d+' m</text><circle cx="104" cy="'+ly+'" r="3" fill="'+z.c+'"/>'}
 svg+='<line x1="270" x2="270" y1="'+(165-R)+'" y2="'+(165+R)+'" stroke="#e0e8e8" stroke-width=".6" opacity=".12"/>';
 const active=marks.find(z=>z.active);
 if(active){let end=Math.max(active.ex,active.lx+19);svg+='<line x1="276" x2="'+end+'" y1="'+active.y+'" y2="'+active.y+'" stroke="'+highlight+'" stroke-width="2.5" stroke-linecap="round"/><circle cx="276" cy="'+active.y+'" r="4" stroke="'+highlight+'" fill="#111a1e" stroke-width="1.9"/>'}
 // Draw labels last so the selected line and closely-spaced references cannot obscure them.
 for(const z of [...marks.filter(z=>!z.active),...marks.filter(z=>z.active)]){svg+='<text x="'+z.lx+'" y="'+(z.y+4)+'" text-anchor="middle" fill="'+(z.active?highlight:'#e1eae6')+'" stroke="#111a1e" stroke-width="4" stroke-linejoin="round" paint-order="stroke" font-size="'+(z.active?15:13)+'" font-weight="'+(z.active?'750':'600')+'">'+z.d+' m</text>'}
 svg+='<text x="'+(W-18)+'" y="324" text-anchor="end" fill="'+(active?highlight:'#a3b8b8')+'" font-size="13" font-weight="650">'+(active?'Target: '+selected+' m':'0 m · no sight reference')+'</text></svg>';
 $('sightGraphic').innerHTML=svg;
 $('sightStats').innerHTML='<div><span>Pin span</span><strong>'+num(layout.span)+' mm</strong></div><div><span>Remaining theoretical space</span><strong class="'+(layout.span<=p.housing?'positive':'negative')+'">'+signed(p.housing-layout.span)+' mm</strong></div>';
 $('pinDepths').innerHTML=pins.map(pin=>'<div><span style="color:'+pin.c+'">'+num(pin.d,0)+' m</span><br><strong>'+num(p.housing/2+pin.mm-layout.mid)+'</strong></div>').join('');
 $('housingStatus').textContent=layout.span<=p.housing?'Fits model':'Exceeds housing';$('housingStatus').classList.toggle('warn',layout.span>p.housing);
}
function renderEnvelope(p,M,S,selected){
 const m=model(p),xs=distances(M),current=worst(p,M,p.pins),old=comparison&&!comparison.error?worst(p,M,comparison.prior):null,ceiling=Math.max(current,old||0,1)*1.13;
 const sx=x=>50+x/M*350,sy=y=>180-y/ceiling*150;
 let svg='<svg viewBox="0 0 420 214" role="img" aria-label="Minimum absolute impact error envelope"><rect x="50" y="20" width="350" height="160" fill="#111a1e" opacity=".5"/>';
 for(let f of [0,.5,1]){let y=f*ceiling/1.13;svg+='<line x1="50" x2="400" y1="'+sy(y)+'" y2="'+sy(y)+'" stroke="#3b5055" stroke-width=".8"/><text x="43" y="'+(sy(y)+4)+'" text-anchor="end" class="axis-text">'+num(y,0)+'</text>'}
 for(let x=0;x<=M;x+=S){svg+='<line x1="'+sx(x)+'" x2="'+sx(x)+'" y1="20" y2="180" stroke="#3b5055" opacity=".4"/><text x="'+sx(x)+'" y="197" text-anchor="middle" class="axis-text">'+x+'</text>'}
 if(old!==null)svg+='<polyline points="'+xs.map(x=>sx(x)+','+sy(m.best(x,comparison.prior))).join(' ')+'" stroke="#f08486" stroke-width="2" fill="none" stroke-dasharray="4 3"/>';
 svg+='<polygon points="'+sx(0)+',180 '+xs.map(x=>sx(x)+','+sy(m.best(x,p.pins))).join(' ')+' '+sx(M)+',180" fill="#53d4a0" opacity=".09"/><polyline points="'+xs.map(x=>sx(x)+','+sy(m.best(x,p.pins))).join(' ')+'" stroke="#53d4a0" stroke-width="2.5" fill="none"/><line x1="'+sx(selected)+'" x2="'+sx(selected)+'" y1="20" y2="180" stroke="#dcebe6" stroke-dasharray="4 4" opacity=".65"/><circle cx="'+sx(selected)+'" cy="'+sy(m.best(selected,p.pins))+'" r="4" fill="#53d4a0"/><text x="10" y="103" transform="rotate(-90 10 103)" class="axis-text" text-anchor="middle">Error (cm)</text><text x="225" y="212" class="axis-text" text-anchor="middle">Distance (m)</text></svg>';
 $('envelopeChart').innerHTML=svg+'<div class="legend">'+(old!==null?'<span><i class="legend-swatch" style="background:#f08486"></i>Previous</span>':'')+'<span><i class="legend-swatch" style="background:#53d4a0"></i>Current</span></div>';
 $('worstStats').innerHTML='<div><span>Maximum error</span><strong>'+num(current)+' cm</strong></div><div><span>At '+selected+' m</span><strong class="positive">'+num(m.best(selected,p.pins))+' cm</strong></div>';
}
function renderAimDiagram(p){
 $('aimDiagram').innerHTML='<svg viewBox="0 0 600 145" role="img" aria-label="Direct arrow alignment compared with illustrative tip alignment"><g stroke="#53696b" fill="none"><path d="M30 50H565" stroke-dasharray="4 4"/><path d="M30 112H565" stroke-dasharray="4 4"/></g><text x="30" y="18" class="chart-label">Direct alignment</text><line x1="35" y1="50" x2="200" y2="50" stroke="#67a8f3" stroke-width="4"/><path d="M200 45l10 5-10 5" fill="#67a8f3"/><text x="30" y="83" class="chart-label">Tip aligned with target</text><circle cx="35" cy="112" r="5" fill="#e8f0ed"/><line x1="35" y1="137" x2="200" y2="112" stroke="#53d4a0" stroke-width="4"/><path d="M197 107l13 3-10 8" fill="#53d4a0"/><text x="240" y="134" class="axis-text">Illustrative offset: '+num(p.offset,1)+' cm</text><circle cx="565" cy="50" r="12" fill="none" stroke="#e5bd69" stroke-width="2"/><circle cx="565" cy="112" r="12" fill="none" stroke="#e5bd69" stroke-width="2"/></svg>';
}
function renderCalibration(){
 const p=bow();
 $('recordReference').innerHTML=p.type==='compound'?p.pins.map(d=>'<option value="'+d+'">'+d+' m pin</option>').join(''):'<option value="direct">Direct alignment</option><option value="tip">Tip on target</option>';
 $('recordDistance').value=workspace.distance||5;
 $('recordList').innerHTML=p.records.length?p.records.map(r=>'<div class="record"><div><strong>'+r.distance+' m · '+safe(typeof r.reference==='number'?r.reference+' m pin':r.reference==='tip'?'tip on target':'direct alignment')+' · '+signed(r.error)+' cm</strong><div class="record-meta">Model: '+signed(prediction(p,r))+' cm · Residual: '+signed(r.error-prediction(p,r))+' cm'+(r.note?' · '+safe(r.note):'')+'</div></div><div class="record-actions"><button class="quiet-button mini" data-edit="'+r.id+'">Edit</button><button class="quiet-button mini danger" data-delete="'+r.id+'">Delete</button></div></div>').join(''):'<div class="empty">No observations yet. Add your first range session reading.</div>';
 $('recordList').querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{p.records=p.records.filter(r=>r.id!==b.dataset.delete);fitResult=null;save();renderCalibration()});
 $('recordList').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{let r=p.records.find(z=>z.id===b.dataset.edit);editRecord=r.id;$('recordDistance').value=r.distance;if(!Array.from($('recordReference').options).some(o=>o.value===String(r.reference)))$('recordReference').add(new Option(String(r.reference)+' m pin',r.reference));$('recordReference').value=r.reference;$('recordError').value=r.error;$('recordNote').value=r.note||'';$('recordForm').querySelector('button').textContent='Update observation';$('recordError').focus()});
 renderFit();
}
function renderFit(){
 if(!fitResult){$('fitResult').innerHTML='';return}
 if(fitResult.error){$('fitResult').innerHTML='<p class="warning small">'+safe(fitResult.error)+'</p>';return}
 $('fitResult').innerHTML='<div class="fit-summary"><strong>'+num(fitResult.speed)+' fps · '+num(fitResult.loss)+'% loss</strong><p class="small muted">RMSE: '+num(fitResult.baseline)+' cm → '+num(fitResult.rmse)+' cm ('+fitResult.count+' observations).</p><p class="fineprint">A fitted model is not a direct velocity measurement. Validate against fresh observations.</p></div><button id="applyFit" class="primary full">Apply fitted model</button>';
 $('applyFit').onclick=()=>{let p=bow();p.speed=fitResult.speed;p.loss=fitResult.loss;p.source='Fitted';fitResult=null;comparison=null;save();renderAll()};
}
function renderProfileForm(){
 const p=bow();for(const [field,id] of Object.entries({name:'profileName',owner:'profileOwner',weight:'profileWeight',draw:'profileDraw',mass:'profileMass',details:'profileDetails',arrow:'profileArrow',notes:'profileNotes'}))$(id).value=p[field]??'';
}
function renderAll(){renderProfiles();renderControls();renderOutput();renderCalibration();renderProfileForm()}
function tab(t){activeTab=t;for(const e of document.querySelectorAll('.tabview'))e.hidden=e.id!==t;document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===t));if(t==='calibration')renderCalibration();if(t==='profiles')renderProfileForm();window.scrollTo({top:0,behavior:'instant'})}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));$('settingsBtn').onclick=()=>tab('profiles');
$('rangeMode').querySelectorAll('button').forEach(b=>b.onclick=()=>setRange(b.dataset.range));
$('focusControl').querySelectorAll('button').forEach(b=>b.onclick=()=>{workspace.focus=b.dataset.focus;save();renderOutput()});
$('aimControl').querySelectorAll('button').forEach(b=>b.onclick=()=>{workspace.aim=b.dataset.aim;save();renderOutput()});
$('distance').oninput=e=>{workspace.distance=Number(e.target.value);save();renderOutput()};
$('resetModel').onclick=()=>{const p=bow();for(const c of controlDefinitions(p))p[c.key]=DEFAULTS[p.id][c.key];p.source='Estimated';comparison=null;fitResult=null;save();renderAll()};
$('practicalBtn').onclick=()=>{bow().pins=[...PRACTICAL];comparison=null;save();renderAll()};
$('originalBtn').onclick=()=>{bow().pins=[18,30,40,55,70];comparison=null;save();renderAll()};
for(const key of ['lock18','lockEnd','fitHousing'])$(key).onchange=e=>{workspace.locks[key]=e.target.checked;comparison=null;save();renderOptimizer();renderOutput()};
$('optimizeBtn').onclick=()=>{let p=bow(),r=optimize(p,maxD(),workspace.locks);if(r){comparison=r;p.pins=r.pins;workspace.focus='all';save()}else comparison={error:'No feasible five-pin layout fits the selected locks and theoretical housing. Try relaxing a constraint.'};renderControls();renderOutput()};
$('recordForm').onsubmit=e=>{e.preventDefault();const p=bow(),r={id:editRecord||Date.now().toString(36)+Math.random().toString(36).slice(2,6),distance:Number($('recordDistance').value),reference:p.type==='compound'?Number($('recordReference').value):$('recordReference').value,error:Number($('recordError').value),note:$('recordNote').value.trim(),date:new Date().toISOString()};if(editRecord)p.records=p.records.map(z=>z.id===editRecord?r:z);else p.records.push(r);editRecord=null;fitResult=null;$('recordForm').querySelector('button').textContent='Add observation';$('recordError').value='';$('recordNote').value='';save();renderCalibration()};
$('fitModel').onclick=()=>{fitResult=fitCalibration(bow(),{fitLoss:$('fitLoss').checked});renderFit()};
$('chronoForm').onsubmit=e=>{e.preventDefault();bow().speed=Number($('chronoSpeed').value);bow().source='Measured';comparison=null;fitResult=null;$('chronoSpeed').value='';save();renderAll()};
$('profileForm').onsubmit=e=>{e.preventDefault();const p=bow();for(const [field,id] of Object.entries({name:'profileName',owner:'profileOwner',weight:'profileWeight',draw:'profileDraw',mass:'profileMass',details:'profileDetails',arrow:'profileArrow',notes:'profileNotes'})){let value=$(id).value.trim();p[field]=['weight','draw','mass'].includes(field)?(value?Number(value):null):value}save();renderAll()};
$('exportBtn').onclick=()=>{let blob=new Blob([JSON.stringify({version:1,workspace},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='arclab-backup.json';a.click();URL.revokeObjectURL(url)};
function validImport(w){
 if(!w||!w.profiles||!Object.keys(DEFAULTS).every(id=>w.profiles[id]))return false;
 for(const id of Object.keys(DEFAULTS)){let p=w.profiles[id];if(p.id!==id||p.type!==DEFAULTS[id].type||typeof p.name!=='string'||!Array.isArray(p.records)||!Array.isArray(p.pins)||!controlDefinitions(p).every(c=>Number.isFinite(p[c.key])&&p[c.key]>=c.min&&p[c.key]<=c.max))return false;
 if(p.type==='compound'&&(p.pins.length!==5||p.pins.some((d,i)=>!Number.isInteger(d)||d<5||d>100||(i>0&&d<=p.pins[i-1]))))return false;
 if(!p.records.every(r=>typeof r.id==='string'&&Number.isFinite(r.distance)&&r.distance>0&&Number.isFinite(r.error)&&(p.type==='compound'?Number.isFinite(r.reference)&&r.reference>0:['direct','tip'].includes(r.reference))))return false;
 }return ['fortis','korean','barebow'].includes(w.active)&&['indoor','outdoor'].includes(w.mode)&&Number.isFinite(w.distance)&&w.distance>=0&&w.distance<=(w.mode==='indoor'?30:70);
}
$('importFile').onchange=async e=>{try{let data=JSON.parse(await e.target.files[0].text());if(data.version!==1||!validImport(data.workspace))throw Error('Invalid or incompatible backup.');if(!confirm('Replace your current ArcLab profiles and calibration records with this backup?'))return;workspace={...workspace,...data.workspace};comparison=null;fitResult=null;editRecord=null;save();renderAll();$('backupMessage').textContent='Backup imported.'}catch(err){$('backupMessage').textContent=err.message||'Could not import backup.'}finally{e.target.value=''}};
$('restoreAll').onclick=()=>{if(!confirm('Restore the original defaults and DELETE all saved calibration observations?'))return;workspace.profiles=clone(DEFAULTS);workspace.active='fortis';workspace.mode='outdoor';workspace.distance=50;workspace.focus='all';workspace.aim='direct';workspace.locks={lock18:true,lockEnd:true,fitHousing:true};comparison=null;fitResult=null;editRecord=null;save();renderAll();$('backupMessage').textContent='Default profiles restored.'};
renderAll();save();
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
