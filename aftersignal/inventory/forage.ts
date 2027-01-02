import type {World} from '../sim.ts'
import {clear,visible} from '../sim.ts'
import {onMap,planAt,sceneOf,waterAt,type Position,type Scene} from '../worldgen/scene.ts'
import {calendarAt,scenarioCalendarStart,validCalendarStart} from '../worldgen/solar.ts'
import {nearRoadHull} from '../worldgen/road-vehicle-state.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'
import {ridingBicycle} from '../worldgen/bicycle-state.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {crossesRoad} from '../worldgen/roads.ts'
import {inShape} from '../worldgen/shape.ts'
import {around,byId,contains,distance,stream} from '../worldgen/spatial.ts'
import {freeHands} from '../survival/model.ts'
import {level,practice,workTime} from '../characters/growth.ts'
import {definition,tickHour} from './catalog.ts'
import {grant} from './actors.ts'
import {rootOf} from './ledger.ts'
import {forageKey,forageLimit,validForageRows} from './forage-state.ts'
const cellM=6
type Source={key:string,point:Position,mask:string,definition:'fresh_15'|'fresh_16',period:number,offset:number}
const staticCache=new WeakMap<Scene,Map<string,Source|null>>()
/** Existing real forest/park polygons only. A seeded abstract fictional
 * resource, not identification of real plants or an OSM flora claim. */
export function forageSource(scene:Scene,key:string):Source|undefined{
 const h=scene.map.header
 if(h.kind!=='osm'||h.testFixture||h.mode!=='map')return
 let cache=staticCache.get(scene);if(!cache)staticCache.set(scene,cache=new Map())
 if(cache.has(key))return cache.get(key)??undefined
 const compute=()=>{
  const ij=forageKey(key);if(!ij)return
  const point={x:ij[0]*cellM+cellM/2,y:ij[1]*cellM+cellM/2,level:0}
  if(!contains(h.bounds,point,.35))return
  const rand=stream(h.seed,'forage-cell-v1',key)
  if(rand()>=.24)return
  const definition=rand()<.5?'fresh_15':'fresh_16',period=(definition==='fresh_15'?12:6)*tickHour
  const offset=Math.floor(rand()*(period/50))*50
  const mask=scene.obstacles.query(around(point,.01)).filter(m=>m.id.startsWith('osm/')&&['forest','park'].includes(m.kind)&&inShape(point,m.shape)).sort(byId)[0]
  if(!mask||planAt(scene,point)||waterAt(scene,point,.35)||scene.roads.query(around(point,.8)).some(r=>!r.tunnel&&crossesRoad(point,point,r,.65)))return
  return {key,point,mask:mask.id,definition,period,offset} as Source
 }
 const result=compute()
 if(cache.size>=512)cache.delete(cache.keys().next().value!)
 cache.set(key,result??null);return result
}
export function forageCycle(source:Source,t:number){
 const cycle=Math.floor((t+source.offset)/source.period)
 return {cycle,next:(cycle+1)*source.period-source.offset}
}
function displayTime(w:World,t:number){
 const start=w.geo?.calendarStart,known=validCalendarStart(start),cal=calendarAt(t,known?start:scenarioCalendarStart),minute=cal.minute
 // Stable actual calendar/time in the revisioned menu. Old saves without
 // calendar date still have the same HH:MM clock; a <=12h cycle is unique.
 return (known?cal.date+' · ':'')+String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')
}
function currentSource(w:World,id:string){
 const p=w.players[id],scene=sceneOf(w)
 if(!p||!w.store||!scene||!p.online||p.hp<=0||p.wake||p.vital.down||p.vital.deceased||p.level||p.track||p.vital.drag||p.vital.crateGrip||inAnyVehicle(w,id)||ridingBicycle(w,id))return
 const key=Math.floor(p.x/cellM)+','+Math.floor(p.y/cellM)
 const point={x:Math.floor(p.x/cellM)*cellM+cellM/2,y:Math.floor(p.y/cellM)*cellM+cellM/2,level:0}
 // No geometry lookup unless the actor is in the one small reachable cell.
 if(distance(p,point)>1.4)return
 const source=forageSource(scene,key)
 if(!source||!onMap(scene,point,.35)||planAt(scene,p)||!clear(w,point)||!visible(w,p,point,false)||
   nearVanHull(w,point,.35)||(w.roadVehicles??[]).some(v=>nearRoadHull(v,point,.35)))return
 return source
}
export type ForageOffer={subject:string,point:Position,label:string,seconds:number,reason?:string,tool?:string}
function offerFor(w:World,id:string,source:Source):ForageOffer{
 const p=w.players[id],s=w.store!,skill=level(p,'nature'),{cycle,next}=forageCycle(source,w.t),rows=s.forage
 const depleted=(rows?.[source.key]??0)>w.t
 const full=!!rows&&!(source.key in rows)&&Object.keys(rows).length>=forageLimit&&!Object.values(rows).some(until=>until<=w.t)
 const known=skill>=3?definition(source.definition).name:undefined
 const reason=depleted?'Участок восстанавливается':full?'Все участки сейчас восстанавливаются':freeHands(p)<1?'Освободите руку':undefined
 return {subject:'forage/'+source.key+'/'+cycle,point:source.point,label:known?'Собрать · '+known:'Собрать природный ресурс',seconds:workTime(p,'nature',3000)/1000,
  ...(reason?{reason}:{}),...(skill>=7?{tool:'Следующее пополнение: '+displayTime(w,next)}:{})}
}
export function forageOffer(w:World,id:string){
 const source=currentSource(w,id);return source?offerFor(w,id,source):undefined
}
/** Called synchronously only by the actual timed room action after its
 * normal movement/damage/cancellation fence. One shared cell/cycle wins. */
export function harvestForage(w:World,id:string,subject:string){
 const source=currentSource(w,id)
 if(!source)return 'Участок недоступен'
 const offer=offerFor(w,id,source)
 if(offer.subject!==subject||offer.reason)return offer.reason??'Участок изменился'
 const s=w.store!,{cycle,next}=forageCycle(source,w.t),rows=s.forage??={}
 // Bounded active exhaustion only. Never evict a still-depleted cell.
 for(const [key,until] of Object.entries(rows))if(until<=w.t)delete rows[key]
 if(Object.keys(rows).length>=forageLimit)return 'Все участки сейчас восстанавливаются'
 rows[source.key]=next
 const portion=grant(w,id,source.definition,1)
 portion.source='forage/'+source.key+'/'+cycle
 practice(w,id,{skill:'nature',op:'gather',object:source.key,source:'Сбор · '+definition(source.definition).name})
 return 'Собрано · '+definition(source.definition).name+' × 1'+(rootOf(s,portion).owner===id?'':' · на земле')
}
/** An old absent ledger is identical. Saved depletion must refer to the
 * same exact real OSM mask and seeded cell/period. A parked object may
 * block access after harvest, but never invalidates the historical state. */
export function validForage(w:World){
 const rows=w.store?.forage
 if(!validForageRows(rows))return false
 if(!rows)return true
 const scene=sceneOf(w);if(!scene)return false
 return Object.entries(rows).every(([key,until])=>{
  const source=forageSource(scene,key)
  return !!source&&(until+source.offset)%source.period===0&&until<=forageCycle(source,w.t).next
 })
}
