import {definition,tickHour} from './catalog.ts'
import {addRoot,move,rootOf,touch} from './ledger.ts'
import {refresh,rollDrops} from './actors.ts'
import {conditions} from '../survival/conditions.ts'
import {visible,type World} from '../sim.ts'
import {localWalls,planAt,sceneOf,traversable,waterAt,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {distance2} from '../worldgen/shape.ts'
import type {Root,Thing} from './model.ts'
import {tentAt} from './tent-shape.ts'
import {freeHands} from '../survival/model.ts'

export const rainCollector='rain-collector'
export const rainPublishTicks=300
// Game-only balance. The existing bucket has 0.08m² catchment. Full rain
// represents 6 mm per game hour, 80% collection: max 384 ml/game hour.
// This is not a new liquid capacity or real-world water treatment guidance.
const catchRate=6*.08*.8*1000
export type RainCatchment={sampled:number,published:number,pending:number}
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
