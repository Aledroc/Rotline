import {roadRunning,roadSeat} from '../worldgen/road-vehicle-state.ts'
import {dist,visible,type World,type Mob} from '../sim.ts'
import {inVan} from '../worldgen/van-seats.ts'
import {stereo,type Cue} from './events.ts'

/** A bounded native vehicle texture, made from periodic irregular harmonics
 * and a circular filtered noise bed. This is mechanical Foley, not music. */
export function engineSamples(rate:number){
 const size=Math.round(rate*1.5),out=new Float32Array(size),noise=new Float32Array(size)
 let seed=74345,low=0,mid=0
 for(let i=0;i<size;i++){seed=Math.imul(seed,1664525)+1013904223>>>0;noise[i]=seed/2147483648-1}
 for(let pass=0;pass<2;pass++)for(let i=0;i<size;i++){
  const t=i/size*2*Math.PI,n=noise[i];low+=.015*(n-low);mid+=.075*(n-mid)
  if(pass)out[i]=.21*Math.sin(t*72+.26*Math.sin(t*3))+.11*Math.sin(t*144)+.05*Math.sin(t*216+.7)+.035*Math.sin(t*183)+.29*(mid-low)+.14*low
 }
 return out
}
const sameFloor=(a:{level?:number,track?:{deck:number}},b:{level?:number,track?:{deck:number}})=>(a.level??0)===(b.level??0)&&(a.track?.deck??0)===(b.track?.deck??0)
const near2=(a:{x:number,y:number},b:{x:number,y:number})=>(a.x-b.x)**2+(a.y-b.y)**2
const seedOf=(s:string)=>{let n=2166136261;for(let i=0;i<s.length;i++)n=Math.imul(n^s.charCodeAt(i),16777619);return n>>>0}
type Play=(w:World,id:string,angle:number,cue:Cue)=>void
/** Snapshot observer, not a second simulation. Audible nearby infected only;
 * no sound for a newly materialized/culled actor, and no new server events. */
export function infectedFoley(play:Play){
 const tracks=new Map<string,{x:number,y:number,at:number,travel:number,nextVoice:number}>();let last=-Infinity,seq=0
 function update(w:World,id:string,angle:number,now:number){
  if(now-last<100)return;last=now
  const p=w.players[id],near:{m:Mob,key:string,d:number}[]=[]
  for(const m of w.mobs){const key=m.uid??m.remains;if(!key||m.hp<=0||!sameFloor(p,m))continue;const d=near2(p,m);if(d>14*14)continue;near.push({m,key,d})}
  near.sort((a,b)=>a.d-b.d);near.length=Math.min(12,near.length)
  const retained=new Set<string>();let steps=2,voices=1
  for(const {m,key,d} of near){
   retained.add(key);const old=tracks.get(key),phase=seedOf(key)%1700
   // A long gap, floor transition or large step is arrival, not a footfall.
   const gap=old?now-old.at:Infinity,delta=old?Math.hypot(m.x-old.x,m.y-old.y):Infinity
   const state=old&&gap<650&&delta<1.6?old:{x:m.x,y:m.y,at:now,travel:0,nextVoice:now+1500+phase}
   state.x=m.x;state.y=m.y;state.at=now;tracks.set(key,state)
   if(state!==old)continue
   const crawling=m.form==='crawling'||!!m.legs?.every(x=>x<=0)
   state.travel+=delta
   const step=state.travel>=(crawling?.40:.70),vocal=m.form!=='caller'&&d<=10*10&&now>=state.nextVoice
   if(step)state.travel=0
   if(vocal)state.nextVoice=now+2100+phase
   if((step&&steps||vocal&&voices)&&visible(w,p,m,false)){
    const cue=(type:string,radius:number)=>play(w,id,angle,{x:m.x,y:m.y,level:m.level,track:m.track,t:w.t,seq:++seq,type,radius})
    if(step&&steps){steps--;cue(crawling?'zdrag':'zstep',12)}
    if(vocal&&voices){voices--;cue('zgroan',11)}
   }
  }
  for(const key of tracks.keys())if(!retained.has(key))tracks.delete(key)
 }
 return {update,reset:()=>{tracks.clear();last=-Infinity},tracked:()=>tracks.size}
}
/** Authoritative public vehicle state, including a seated driver after a stall. */
export const engineRunning=(w:World)=>!!w.driver&&w.fixed&&(w.vehicleStatus?.fuelMl??1)>0&&!w.vehicleStatus?.heatLocked&&!w.vehicleStatus?.electricalLocked&&!w.vehicleStatus?.oilLocked&&!w.vehicleStatus?.feedLocked
export function engineTransition(prior:boolean|undefined,w:World){
 const running=engineRunning(w)
 return prior===undefined||prior===running?undefined:running?'motorStart':(w.vehicleStatus?.heatLocked||w.vehicleStatus?.electricalLocked||w.vehicleStatus?.oilLocked||w.vehicleStatus?.feedLocked)?'motorStall':'motorStop'
}
export function sceneSfx(ac:AudioContext,play:Play){
 let engine:AudioBufferSourceNode|undefined,gain:GainNode|undefined,filter:BiquadFilterNode|undefined,pan:StereoPannerNode|undefined,buffer:AudioBuffer|undefined
 let prior:boolean|undefined,priorId:string|undefined,serial=0,previous=-Infinity,quietAt=0,closed=false
 const infected=infectedFoley(play)
 function stop(){if(!engine)return;try{engine.stop()}catch{}engine.disconnect();gain?.disconnect();pan?.disconnect();filter?.disconnect();engine=gain=filter=pan=undefined;quietAt=0}
 function start(){
  if(engine)return
  if(!buffer){const rate=Math.min(24000,ac.sampleRate),data=engineSamples(rate);buffer=ac.createBuffer(1,data.length,rate);buffer.copyToChannel(data,0)}
  engine=ac.createBufferSource();engine.buffer=buffer;engine.loop=true;gain=ac.createGain();gain.gain.value=0
  pan=ac.createStereoPanner();filter=ac.createBiquadFilter();filter.type='lowpass';engine.connect(filter).connect(gain).connect(pan).connect(ac.destination);engine.start()
 }
 function update(w:World,id:string,angle:number,now:number,hidden=false){
  if(closed)return
  if(hidden||ac.state!=='running'){stop();infected.reset();prior=undefined;priorId=undefined;return}
  if(now-previous<100)return;previous=now
  const p=w.players[id],own=roadSeat(w,id)?.vehicle,original=w.sites[1]
  // One bounded motor source, prioritizing the current cabin and then the
  // nearest actually running car on the same deck. No extra loop per car.
  const other=(w.roadVehicles??[]).filter(v=>roadRunning(v)&&sameFloor(p,v)&&dist(p,v)<30).sort((a,b)=>near2(p,a)-near2(p,b))[0]
  const road=own??(!inVan(w,id)&&other&&(!engineRunning(w)||!sameFloor(p,original)||near2(p,other)<near2(p,original))?other:undefined)
  const van=road??original,running=road?roadRunning(road):engineRunning(w),vehicleId=road?.id??'van'
  const distance=dist(p,van),same=sameFloor(p,van),audible=same&&distance<30
  const cue=priorId!==vehicleId?(priorId!==undefined&&running?'motorStart':undefined):road?(prior===undefined||prior===running?undefined:running?'motorStart':road.fuelMl&&road.condition&&!road.feedLocked?'motorStop':'motorStall'):engineTransition(prior,w)

  if(cue&&audible)play(w,id,angle,{x:van.x,y:van.y,level:van.level,track:van.track,t:w.t,seq:++serial,type:cue,radius:30})
  prior=running;priorId=vehicleId
  if(!audible||!running){
   if(engine){if(!quietAt){quietAt=now;gain!.gain.setTargetAtTime(0,ac.currentTime,.028)}else if(now-quietAt>180)stop()}
  }else{
   quietAt=0;start();const seated=road?own===road:inVan(w,id),clear=seated||visible(w,p,van,false),speed=Math.abs(van.speed??0),at=ac.currentTime
   const level=(seated?.21:clear?.16:.055)*(1-distance/30)/(1+distance*.09)
   gain!.gain.setTargetAtTime(level,at,.09);filter!.frequency.setTargetAtTime(seated?620:clear?1600:390,at,.11)
   engine!.playbackRate.setTargetAtTime(.72+Math.min(1.02,speed*.08),at,.10);pan!.pan.setTargetAtTime(seated?0:stereo(van.x-p.x,van.y-p.y,angle),at,.10)
  }
  infected.update(w,id,angle,now)
 }
 return {update,close:()=>{closed=true;stop();infected.reset();buffer=undefined},sources:()=>Number(!!engine)}
}
