import {definition,tickHour} from './catalog.ts'
import {addRoot,move,rootOf,touch} from './ledger.ts'
import {refresh,rollDrops} from './actors.ts'
import {conditions} from '../survival/conditions.ts'
import {visible,type World} from '../sim.ts'
import {localWalls,planAt,sceneOf,traversable,waterAt,type Position} from '../worldgen/scene.ts'
import {distance,around} from '../worldgen/spatial.ts'
import {occupiesRoad} from '../worldgen/roads.ts'
import {distance2,orientedBox} from '../worldgen/shape.ts'
import type {Root,Thing} from './model.ts'
import {tentAt} from './tent-shape.ts'
import {freeRainTank,tankId} from './rain-state.ts'
import {freeHands} from '../survival/model.ts'

export const rainCollector='rain-collector'
export const rainPublishTicks=300
// Game-only balance. The existing bucket has 0.08m² catchment. Full rain
// represents 6 mm per game hour, 80% collection: max 384 ml/game hour.
// This is not a new liquid capacity or real-world water treatment guidance.
const catchRate=6*.08*.8*1000
export type RainCatchment={sampled:number,published:number,pending:number,yaw?:number,depth?:number}
export const catchVolume=(ticks:number,intensity:number)=>Math.max(0,ticks)*Math.max(0,Math.min(1,intensity))*catchRate/tickHour
const cap=()=>definition('camp_07').liquidMl
const bucket=(w:World,b:Root)=>b.rain&&b.object===rainCollector&&b.kind==='ground'&&!b.unavailable&&b.contents.length===1&&w.store!.items[b.contents[0]]?.definitionId==='camp_07'?w.store!.items[b.contents[0]]:undefined
function outdoor(w:World,q:Position){
 const s=sceneOf(w)
 return !!s&&!q.level&&!q.track&&!planAt(s,q)&&!tentAt(w,q)&&!waterAt(s,q,.38)&&traversable(s,w,q,q,'walk')&&
  !localWalls(w,q,.9).some(e=>['door','arch','window'].includes(e.kind)&&distance2(q,e.a,e.b)<.75**2)
}
export function rainPlacement(w:World,id:string){
 const p=w.players[id],s=sceneOf(w)
 if(!s||p.level||p.track||planAt(s,p))return
 for(const radius of [.72,1,1.25])for(let i=0;i<8;i++){
  const angle=p.motion.yaw+i*Math.PI/4,q={x:Math.round((p.x+radius*Math.cos(angle))*4)/4,y:Math.round((p.y+radius*Math.sin(angle))*4)/4,level:0}
  if(distance(p,q)>.1&&distance(p,q)<=1.4&&outdoor(w,q)&&visible(w,p,q,false)&&
    !Object.values(w.store!.roots).some(b=>b.where&&b.contents.length&&!b.where.level&&!b.where.track&&distance(b.where,q)<.4))return q
 }
}
export function deployRain(w:World,id:string,v:Thing){
 const s=w.store!,p=w.players[id]
 if(v.definitionId!=='camp_07'||v.durability<=0||v.bound||v.sealed||rootOf(s,v).owner!==id)return 'NO_ACCESS'
 if(rootOf(s,v).kind!=='hands'&&freeHands(p)<1)return 'NEED_HANDS'
 if(v.fluid&&v.fluid.type!=='drink_01')return 'Сначала освободите ведро от другого содержимого'
 const where=rainPlacement(w,id);if(!where)return 'Нужна открытая площадка снаружи, вдали от входа'
 const root=addRoot(s,'g/'+(++s.serial).toString(36),'ground','Дождевое ведро · 10 л',{where,object:rainCollector})
 const result=move(s,v,root)
 if(result.code){delete s.roots[root.id];return result.code}
 root.rain={sampled:w.t,published:w.t,pending:0};touch(s,root);refresh(w,id);rollDrops(w)
 return ''
}
/** Called from the already existing decay pass, once for an actual deployed
 * bucket. Integrate game time with the same sampled weather; publish only at
 * 300-tick boundaries to avoid frequent inventory revisions/critical saves.
 * Repeated calls on the same tick add nothing. No offline wall-clock filling. */
export function collectRain(w:World,b:Root,force=false){
 if(b.rain?.yaw!==undefined)return collectLargeRain(w,b,force)
 const s=w.store!,v=bucket(w,b),catchment=b.rain
 if(!v||!catchment||!b.where||(!force&&catchment.sampled>=w.t))return
 const dt=Math.max(0,w.t-catchment.sampled);catchment.sampled=Math.max(catchment.sampled,w.t)
 const weather=conditions(w),room=Math.max(0,cap()-(v.fluid?.ml??0))
 if(v.durability<=0||v.fluid&&v.fluid.type!=='drink_01'||!room){catchment.pending=0;catchment.published=w.t;return}
 // Position was checked at installation. Terrain/roof geometry is immutable
 // in this version. Recheck at publication, not for every elapsed sample.
 if(weather.tempC>0&&!w.region.endsWith('~polar'))catchment.pending=Math.min(room,catchment.pending+catchVolume(dt,weather.rain))
 if(!force&&w.t-catchment.published<rainPublishTicks)return
 catchment.published=w.t
 const n=Math.min(room,Math.floor(catchment.pending));if(n<=0)return
 if(!outdoor(w,b.where)){catchment.pending=0;return}
 catchment.pending-=n
 const f=v.fluid,old=f?.ml??0,total=old+n
 v.fluid={type:'drink_01',ml:total,quality:((f?.quality??0)*old+45*n)/total,tempC:((f?.tempC??weather.tempC)*old+weather.tempC*n)/total,warm:f?.warm??0}
 touch(s,v)
 const visual=w.drops.find(q=>q.id===b.id);if(visual)visual.rain=Math.ceil(total/cap()*10)
}

/** GDD §12 game-only model: exact 2 m² catchment × 80% = 1600 ml/mm
 * at a clean screen. Weather already maps full LIQUID precip to 6 mm/h.
 * Do not change the existing 0.08m² bucket path or its legacy state. */
export const largeTankMl=80000,catchmentArea=2,catchEfficiency=.8
const halfWidth=.70,halfLength=catchmentArea/(4*halfWidth),maxSpill=1e9
export const largeCatchMl=(mm:number,dirt=0)=>Math.max(0,mm)*catchmentArea*catchEfficiency*1000*(1-Math.max(0,Math.min(100,dirt))*.9/100)
export type LargeRainPlacement={where:Position,yaw:number}
export {freeRainTank} from './rain-state.ts'
const axes=(yaw:number)=>({x:Math.cos(yaw),y:Math.sin(yaw)})
function largeOutdoor(w:World,p:LargeRainPlacement,ignore?:Root,install=false){
 const s=sceneOf(w),q=p.where;if(!s||q.level||q.track||!Number.isFinite(p.yaw))return false
 const a=axes(p.yaw),shape=orientedBox(q,a,halfLength+.05,halfWidth+.05)
 // The complete actual 2m² panel has to be outside and away from entries,
 // bridges/water, pedestrian routes and roads. Test its centre + perimeter;
 // no hidden placeholder footprint and no extra collision bodies per tick.
 const samples=[q,...[-1,0,1].flatMap(x=>[-1,0,1].filter(y=>x||y).map(y=>({x:q.x+x*a.x*(halfLength+.05)-y*a.y*(halfWidth+.05),y:q.y+x*a.y*(halfLength+.05)+y*a.x*(halfWidth+.05),level:0})))]
 if(samples.some(v=>!outdoor(w,v)))return false
 if(s.roads.query(around(q,2.4)).some(r=>!r.tunnel&&!r.bridge&&r.level===0&&occupiesRoad(shape,r,.35)))return false
 if(localWalls(w,q,1.8).some(e=>['door','arch','window'].includes(e.kind)&&distance2(q,e.a,e.b)<1.55**2))return false
 if(install&&Object.values(w.store!.roots).some(r=>r!==ignore&&r.kind==='ground'&&r.where&&!r.where.level&&!r.where.track&&r.contents.length&&distance(q,r.where)<(r.rain?.yaw!==undefined||r.tentYaw!==undefined?2.45:1.04)))return false
 return true
}
export function validLargeRainPlacement(w:World,id:string,placement:LargeRainPlacement,source?:Root){
 const p=w.players[id],s=sceneOf(w),q=placement.where
 return !!s&&!p.level&&!p.track&&!planAt(s,p)&&distance(p,q)>=1.08&&distance(p,q)<=1.4&&visible(w,p,q,false)&&traversable(s,w,p,q,'walk')&&largeOutdoor(w,placement,source,true)
}
export function largeRainPlacement(w:World,id:string,source?:Root):LargeRainPlacement|undefined{
 const p=w.players[id],yaw=Math.round(p.motion.yaw/(Math.PI/2))*Math.PI/2
 for(const r of [1.2,1.3,1.4])for(let i=0;i<8;i++){const a=yaw+i*Math.PI/4,row={where:{x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r,level:0},yaw:Math.round(a/(Math.PI/2))*Math.PI/2};if(validLargeRainPlacement(w,id,row,source))return row}
}
/** Caller proves and reserves the actual empty tank + all finite frame parts;
 * move once before any spend, then keep the mounted frame on the same ID. */
export function mountLargeRain(w:World,id:string,v:Thing,p:LargeRainPlacement,assemble=false){
 const s=w.store!,actor=w.players[id],source=rootOf(s,v)
 if(v.definitionId!==tankId||v.durability<=0||v.bound||v.sealed||source.rain||!!v.rainFrame===assemble||v.fluid&&!['drink_01','drink_02','drink_11'].includes(v.fluid.type)||assemble&&!freeRainTank(v,source))return 'Нужен целый свободный бак с правильным каркасом'
 if(source.owner!==id&&!(source.kind==='ground'&&!source.owner&&source.where&&v.parent===source.id&&distance(actor,source.where)<=1.4&&visible(w,actor,source.where,false)))return 'NO_ACCESS'
 if(source.kind!=='hands'&&freeHands(actor)<2)return 'NEED_HANDS'
 if(!validLargeRainPlacement(w,id,p,source))return 'Нужна открытая площадка 2 м² вдали от дверей и дорог'
 const root=addRoot(s,'g/'+(++s.serial).toString(36),'ground','Дождесборник · 80 л',{where:p.where,object:rainCollector}),result=move(s,v,root)
 if(result.code){delete s.roots[root.id];return result.code}
 if(assemble)v.rainFrame={dirt:0,overflowMl:0}
 root.rain={sampled:w.t,published:w.t,pending:0,yaw:p.yaw,depth:0};touch(s,v);refresh(w,id);rollDrops(w)
 return ''
}
export function redeployLargeRain(w:World,id:string,v:Thing){
 const p=largeRainPlacement(w,id,rootOf(w.store!,v));if(!p)return 'Нужна открытая площадка 2 м² вдали от дверей и дорог'
 return mountLargeRain(w,id,v,p)
}
export function cleanLargeRain(w:World,id:string,v:Thing){
 const s=w.store!,actor=w.players[id],r=rootOf(s,v)
 if(!v.rainFrame||r.rain?.yaw===undefined||!r.where||distance(actor,r.where)>1.4||!visible(w,actor,r.where,false))return 'NO_ACCESS'
 if(freeHands(actor)<1)return 'NEED_HANDS'
 if(v.rainFrame.dirt<=0)return 'Решётка уже чистая'
 v.rainFrame.dirt=0;touch(s,v);rollDrops(w);return ''
}
function collectLargeRain(w:World,b:Root,force=false){
 const s=w.store!,v=s.items[b.contents[0]],r=b.rain
 if(!v?.rainFrame||v.definitionId!==tankId||v.durability<=0||!r||r.yaw===undefined||!b.where||b.unavailable||(!force&&r.sampled>=w.t))return
 const dt=Math.max(0,w.t-r.sampled);r.sampled=Math.max(w.t,r.sampled)
 const weather=conditions(w),frame=v.rainFrame,mm=weather.tempC>0&&!w.region.endsWith('~polar')?Math.max(0,Math.min(1,weather.rain))*dt*6/tickHour:0
 // Accrue fractional quantities; only publish at the EXISTING batch boundary.
 // If the screen gets blocked by a later placed tent, the captured interval
 // is conservatively discarded. Packed tank does not receive offline rain.
 if(mm>0){r.pending=Math.min(1e9,r.pending+largeCatchMl(mm,frame.dirt));r.depth=Math.min(1e6,(r.depth??0)+mm)}
 if(!force&&w.t-r.published<rainPublishTicks)return
 r.published=w.t
 if(!largeOutdoor(w,{where:b.where,yaw:r.yaw})){r.pending=0;r.depth=0;return}
 const n=Math.floor(r.pending),depth=r.depth??0
 if(n<=0&&depth<=0)return
 r.depth=0;r.pending-=n
 const old=v.fluid?.ml??0,added=Math.min(largeTankMl-old,n),spill=n-added
 // Screen fouling is actual cumulative gameplay maintenance, not invented
 // potability. Cleaning never changes the already collected liquid quality.
 frame.dirt=Math.min(100,frame.dirt+depth*.55)
 frame.overflowMl=Math.min(maxSpill,frame.overflowMl+spill)
 if(added>0){const f=v.fluid,total=old+added;v.fluid={type:f?.type??'drink_01',ml:total,quality:((f?.quality??0)*old+45*added)/total,tempC:((f?.tempC??weather.tempC)*old+weather.tempC*added)/total,warm:f?.warm??0}}
 touch(s,v)
 const visual=w.drops.find(q=>q.id===b.id);if(visual){visual.rain=Math.ceil((v.fluid?.ml??0)/largeTankMl*10);visual.rainClog=Math.round(frame.dirt/10)}
}
