import {visible,type World} from '../sim.ts'
import {conditions} from '../survival/conditions.ts'
import {freeHands} from '../survival/model.ts'
import {sceneOf,planAt,traversable,waterAt,localWalls,type Scene,type Position} from '../worldgen/scene.ts'
import {distance,around,between,type XY} from '../worldgen/spatial.ts'
import {edges,inShape,intersects,orientedBox,distance2} from '../worldgen/shape.ts'
import {roadBounds} from '../worldgen/road-vehicle-state.ts'
import {occupiesRoad} from '../worldgen/roads.ts'
import {solarSampler} from '../worldgen/solar.ts'
import {groundSun} from '../worldgen/shadows.ts'
import {storeyHeight} from '../district-stack.ts'
import {tentAt,tentHeight} from './tent-shape.ts'
import {ground,refresh,rollDrops} from './actors.ts'
import {addRoot,isItem,line,move,rootOf,touch} from './ledger.ts'
import {tickHour} from './catalog.ts'
import type {Root,Thing} from './model.ts'
import {solarObject,solarPowerRoot,solarL,solarB,solarCapacityWh,solarEfficiency,solarPublishTicks,solarWatts,type SolarMount} from './solar-panel-state.ts'

const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
const sunCache=new WeakMap<World,ReturnType<typeof solarSampler>>()
const axes=(yaw:number)=>({x:Math.cos(yaw),y:Math.sin(yaw)})
export type SolarPlacement={where:Position,yaw:number}
function bounds(q:Position,yaw:number){const a=axes(yaw);return orientedBox(q,a,solarL+.05,solarB+.05)}
function panelPoint(q:Position,a:XY,x:number,y:number):Position{return {x:q.x+x*a.x-y*a.y,y:q.y+x*a.y+y*a.x,level:0}}
function openGround(w:World,p:SolarPlacement,ignore?:Root){
 const s=sceneOf(w),q=p.where;if(!s||q.level||q.track)return false
 const a=axes(p.yaw),samples=[q,...[-1,0,1].flatMap(x=>[-1,0,1].filter(y=>x||y).map(y=>panelPoint(q,a,x*(solarL+.05),y*(solarB+.05))))]
 if(samples.some(v=>planAt(s,v)||tentAt(w,v)||waterAt(s,v,.25)||!traversable(s,w,v,v,'walk')))return false
 const corners=[panelPoint(q,a,-solarL,-solarB),panelPoint(q,a,solarL,-solarB),panelPoint(q,a,solarL,solarB),panelPoint(q,a,-solarL,solarB)]
 if(corners.some((v,i)=>!traversable(s,w,v,corners[(i+1)%4],'walk')))return false
 if(s.roads.query(around(q,2.1)).some(r=>r.level===0&&!r.bridge&&!r.tunnel&&occupiesRoad(bounds(q,p.yaw),r,.30)))return false
 return !localWalls(w,q,1.5).some(e=>['door','arch','window'].includes(e.kind)&&distance2(q,e.a,e.b)<1.12**2)&&
  !Object.values(w.store!.roots).some(r=>r!==ignore&&r.kind==='ground'&&r.where&&!r.where.level&&!r.where.track&&r.contents.length&&distance(q,r.where)<(r.solar||r.rain?.yaw!==undefined||r.tentYaw!==undefined?2.15:.95))&&
  distance(q,w.sites[1])>3.5&&!(w.roadVehicles??[]).some(v=>distance(v,q)<Math.hypot(roadBounds(v).halfLength,roadBounds(v).halfWidth)+.95)
}
export function solarPlacement(w:World,id:string,ignore?:Root):SolarPlacement|undefined{
 const p=w.players[id],s=sceneOf(w);if(!p||!s||p.level||p.track||planAt(s,p))return
 const yaw=Math.round(p.motion.yaw/(Math.PI/2))*Math.PI/2
 for(const r of [1.12,1.25,1.38])for(let i=0;i<8;i++){const angle=yaw+i*Math.PI/4,q=panelPoint(p,axes(angle),r,0),pose={where:q,yaw:Math.round((angle+Math.PI/2)/(Math.PI/2))*Math.PI/2};if(distance(p,q)<=1.4&&visible(w,p,q,false)&&traversable(s,w,p,q,'walk')&&openGround(w,pose,ignore))return pose}
}
function installed(w:World,r:Root){
 const s=w.store!,slot=s.roots[solarPowerRoot(r.id)],block=slot?.contents.length===1?s.items[slot.contents[0]]:undefined
 return slot?.kind==='installed'&&slot.object===r.id&&block?.definitionId==='power_05'&&block.parent===slot.id?{slot,block}:undefined
}
const actualPanel=(w:World,r:Root)=>r.kind==='ground'&&r.object===solarObject&&r.solar&&r.where&&r.contents.length===1&&w.store!.items[r.contents[0]]?.definitionId==='power_16'?w.store!.items[r.contents[0]]:undefined
/** Ray traverses real extruded floor shape, including setbacks/courtyards and
 * above-ground sections; actual floor z interval, not a 2D facade guess.
 * Limit to the local 180m sunlight horizon; distant terrain and trees are not
 * modeled here. At horizon the panel produces negligible/zero direct power. */
function rayShade(scene:Scene,w:World,at:Position,dir:XY,slope:number){
 const max=180,z=.56
 const end={x:at.x+dir.x*max,y:at.y+dir.y*max}
 if(slope<=0)return false
 const candidates=scene.index.query(between(at,end))
 for(const plan of candidates){if(plan.level<0)continue
  const low=Math.max(0,(plan.level*storeyHeight-z)/slope),high=Math.min(max,((plan.level+1)*storeyHeight-z)/slope)
  if(high<=low)continue
  const a={x:at.x+dir.x*low,y:at.y+dir.y*low},b={x:at.x+dir.x*high,y:at.y+dir.y*high}
  if(inShape(a,plan.shape)||inShape(b,plan.shape)||edges(plan.shape).some(e=>intersects(a,b,e.a,e.b)))return true
 }
 // A later nearby soft roof also blocks the real panel's sunlight. Its
 // existing ground spatial index makes this a bounded local probe.
 for(const h of [.65,1.0,tentHeight]){const n=(h-z)/slope;if(n<=0||n>max)continue;if(tentAt(w,{x:at.x+dir.x*n,y:at.y+dir.y*n,level:0}))return true}
 return false
}
function currentSun(w:World,scene:Scene){
 let sampler=sunCache.get(w);if(!sampler){sampler=solarSampler();sunCache.set(w,sampler)}
 const sample=sampler(w.t,scene.map.header.lat,w.geo?.calendarStart)
 if(sample)return {sun:Math.max(0,sample.sinAltitude),dir:{x:-sample.shadowX,y:-sample.shadowY}}
 // New deployment in a legacy no-calendar district follows its unchanged
 // original visual day clock, not a fictitious newly assigned date.
 const minute=(1100+Math.floor(w.t/50))%1440,phase=clamp((minute-300)/900,0,1),sun=Math.sin(Math.PI*phase),cast=groundSun(w.t,0),len=Math.hypot(cast.x,cast.y)
 return {sun:phase===0||phase===1?0:sun,dir:len?{x:-cast.x/len,y:-cast.y/len}:{x:0,y:0}}
}
const weatherOf=(w:World)=>conditions(w) as ReturnType<typeof conditions>&{precip?:number,snow?:boolean}
export function sampleSolar(w:World,r:Root,v:Thing){
 const state=r.solar!,scene=sceneOf(w),weather=weatherOf(w)
 const cloud=clamp(weather.precip??weather.rain,0,1)
 state.cloud=cloud;state.shade=0
 if(!scene||!r.where||v.durability<=0){state.watts=0;return}
 const {sun,dir}=currentSun(w,scene)
 if(sun<=1e-8){state.watts=0;return}
 const slope=sun/Math.max(1e-8,Math.sqrt(Math.max(0,1-sun*sun))),axis=axes(state.yaw)
 if(Math.hypot(dir.x,dir.y)>.1){for(const x of [-solarL*.65,0,solarL*.65])if(rayShade(scene,w,panelPoint(r.where,axis,x,0),dir,slope))state.shade+=1/3}
 else if(tentAt(w,r.where))state.shade=1
 state.watts=solarWatts(sun,cloud,state.shade,v.dirt,state.snow,v.durability)
}
export function solarView(w:World,r:Root){const mount=r.solar!,block=installed(w,r)?.block;return {...mount,...(block?{wh:block.charge}:{})}}
export function solarLook(w:World,r:Root,v:Thing){return {yaw:r.solar!.yaw,dirt:Math.round(v.dirt/10),snow:Math.round(r.solar!.snow/10),connected:!!installed(w,r)}}
/** The already scheduled decay calls this only for actual deployed roots.
 * Hold the preceding sampled watts through each 300-tick interval; retain
 * sub-wh precision. Physical byte/ledger revisions only at publication and
 * actual mount actions. No offline wallclock, battery remains real and finite. */
export function advanceSolar(w:World,r:Root,force=false){
 const v=actualPanel(w,r),state=r.solar;if(!v||!state||(!force&&state.sampled>=w.t))return
 const s=w.store!,device=installed(w,r),dt=Math.max(0,w.t-state.sampled),weather=weatherOf(w),precip=clamp(weather.precip??weather.rain,0,1),snow=weather.snow??weather.tempC<=0
 state.sampled=Math.max(w.t,state.sampled)
 if(device&&device.block.durability>0)state.pendingWh=Math.min(Math.max(0,solarCapacityWh-device.block.charge),state.pendingWh+dt*state.watts*solarEfficiency/tickHour)
 else state.pendingWh=0
 state.pendingDirt=clamp(state.pendingDirt+dt*(.30+(!snow?precip*.9:0))/tickHour,0,100)
 state.pendingSnow=clamp(state.pendingSnow+dt*(snow?15*precip:weather.tempC>0?-Math.min(24,weather.tempC*2):0)/tickHour,-100,100)
 if(!force&&w.t-state.published<solarPublishTicks)return
 state.published=state.sampled
 if(device&&state.pendingWh>0){const block=device.block,next=Math.min(solarCapacityWh,block.charge+state.pendingWh);if(next!==block.charge){block.charge=next;touch(s,block)}}
 state.pendingWh=0
 // Continuous physical grime/cover is visible on the ordinary private
 // inventory cadence; structural revisions are reserved for use actions, so
 // cleaning/disconnect cannot fail randomly at a background batch edge.
 v.dirt=clamp(v.dirt+state.pendingDirt,0,100);state.snow=clamp(state.snow+state.pendingSnow,0,100);state.pendingDirt=0;state.pendingSnow=0
 sampleSolar(w,r,v)
 const visual=w.drops.find(d=>d.id===r.id);if(visual)visual.solar=solarLook(w,r,v)
}
export function deploySolar(w:World,id:string,v:Thing){
 const s=w.store!,actor=w.players[id],source=rootOf(s,v)
 if(!sceneOf(w)||source.owner!==id||v.definitionId!=='power_16'||v.durability<=0||v.bound||v.sealed||v.count!==1)return 'NO_ACCESS'
 if(source.kind!=='hands'&&freeHands(actor)<2)return 'NEED_HANDS'
 const pose=solarPlacement(w,id,source);if(!pose)return 'Нужна свободная площадка снаружи вдали от дверей и проезда'
 const root=addRoot(s,'g/'+(++s.serial).toString(36),'ground','Солнечный модуль · 180 Вт',{where:pose.where,object:solarObject}),result=move(s,v,root)
 if(result.code){delete s.roots[root.id];return result.code}
 root.solar={yaw:pose.yaw,sampled:w.t,published:w.t,pendingWh:0,pendingDirt:0,pendingSnow:0,watts:0,shade:0,cloud:0,snow:0};v.bound='deployed-solar';delete v.active;sampleSolar(w,root,v);touch(s,root,v);refresh(w,id);rollDrops(w);return ''
}
function reachable(w:World,id:string,v:Thing){const r=rootOf(w.store!,v),p=w.players[id];if(actualPanel(w,r)!==v||v.bound!=='deployed-solar'||!r.where||p.level||p.track||distance(p,r.where)>1.4||!visible(w,p,r.where,false))return;return r}
export function useSolar(w:World,id:string,v:Thing,option:string,other?:Thing){
 if(option==='solar-deploy')return deploySolar(w,id,v)
 const s=w.store!,p=w.players[id],r=reachable(w,id,v);if(!r)return 'NO_ACCESS'
 const device=installed(w,r)
 if(option==='solar-attach'){
  if(device||s.roots[solarPowerRoot(r.id)])return 'Сначала отсоедините существующий блок'
  if(!other||other.definitionId!=='power_05'||other.durability<=0||other.bound||other.active||other.charge>solarCapacityWh||s.equipment.power_05===other.id||rootOf(s,other).owner!==id||line(s,other).some(n=>isItem(n)&&n.sealed))return 'Нужен ваш исправный резервный блок'
  if(rootOf(s,other).kind!=='hands'&&freeHands(p)<2)return 'NEED_HANDS'
  advanceSolar(w,r,true)
  const slot=addRoot(s,solarPowerRoot(r.id),'installed','Накопитель солнечного модуля',{object:r.id,where:r.where,capacityMl:8000,lengthMm:400,maxLoadG:9000}),result=move(s,other,slot,1,{internal:true})
  if(result.code){delete s.roots[slot.id];return result.code}
  other.bound='solar-reserve';touch(s,other,r,v);refresh(w,id);rollDrops(w);return ''
 }
 if(option==='solar-detach'){
  if(!device)return 'Резервный блок не подключён'
  if(freeHands(p)<2)return 'NEED_HANDS'
  advanceSolar(w,r,true)
  const {slot,block}=device,result=move(s,block,ground(s,p,'Отсоединённый резервный блок'),1,{internal:true});if(result.code)return result.code
  delete block.bound;delete s.roots[slot.id];touch(s,block,r,v);refresh(w,id);rollDrops(w);return ''
 }
 if(option==='solar-clean'){
  if(freeHands(p)<1)return 'NEED_HANDS'
  if(v.dirt<=0&&r.solar!.snow<=0&&r.solar!.pendingDirt<=0)return 'Модуль уже чистый'
  advanceSolar(w,r,true);v.dirt=0;r.solar!.snow=0;sampleSolar(w,r,v);touch(s,v);rollDrops(w);return ''
 }
 if(option==='solar-fold'){
  if(device)return 'Сначала отсоедините резервный блок'
  if(freeHands(p)<2)return 'NEED_HANDS'
  advanceSolar(w,r,true);delete r.solar;delete r.object;delete v.bound;r.label='Сложенный солнечный модуль';touch(s,v);rollDrops(w);return ''
 }
 return 'BAD_COMMAND'
}
