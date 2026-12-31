import type {World} from '../sim.ts'
import {clear,visible} from '../sim.ts'
import {change,planAt,sceneOf,traversable,waterAt,type Position} from '../worldgen/scene.ts'
import {around,distance} from '../worldgen/spatial.ts'
import {distance2} from '../worldgen/shape.ts'
import {carrying,ground,notify,refresh,rollDrops,wear} from './actors.ts'
import {consume,move,rootOf,touch} from './ledger.ts'
import {drain} from './care.ts'
import type {Thing} from './model.ts'
import {conditions} from '../survival/conditions.ts'
import {freeHands} from '../survival/model.ts'
import {practice} from '../characters/growth.ts'
import {generatorEnergy,generatorKey,generatorPublic,tankMl,type GeneratorPublic} from './generator-state.ts'

const installed=(w:World)=>{
 const s=w.store,id=s?.equipment.power_15,v=id?s!.items[id]:undefined
 return v?.definitionId==='power_15'&&v.parent==='home/power'?v:undefined
}
const trackedFailures=new WeakSet<World>()
function safePlace(w:World,q:Position){
 const scene=sceneOf(w),a=w.sites[0].outside
 if(!scene||!a||q.level||q.track||distance(a,q)>6||
    distance(w.sites[0].door??a,q)<2.1||!clear(w,q)||planAt(scene,q)||waterAt(scene,q,.75))return false
 if(scene.walls.some(around(q,.8),e=>e.level===0&&distance2(q,e.a,e.b)<.75**2))return false
 return traversable(scene,w,a,q,'walk')
}
export function generatorPlacement(w:World,near:Position){
 const p={x:near.x,y:near.y,level:0},scene=sceneOf(w);let fallback:Position|undefined
 for(const r of [.85,1.3,2.1,2.7])for(let i=0;i<8;i++){
  const q={x:p.x+Math.cos(i*Math.PI/4)*r,y:p.y+Math.sin(i*Math.PI/4)*r,level:0}
  if(!safePlace(w,q)||!visible(w,p,q,false))continue
  const onRoad=scene?.roads.query(around(q,5)).some(road=>road.level===0&&distance2(q,road.a,road.b)<(road.width/2+.6)**2)
  if(!onRoad)return q
  fallback??=q
 }
 return fallback
}
function projection(w:World,where:Position,v:Thing,output=0):GeneratorPublic{
 const fuel=Math.max(0,w.store!.van.diesel)
 return {where,running:!!v.active,fuelMl:Math.ceil(fuel/100)*100,condition:Math.ceil(v.durability),
  ceiling:v.maxDurability??100,outputW:Math.round(output/10)*10}
}
function publish(w:World,where:Position,v:Thing,output=0,action=false){
 const meta=projection(w,where,v,output),old=generatorPublic(w)
 if(action||!old){change(w,generatorKey,{generator:meta});return}
 if(old.running!==meta.running||old.fuelMl!==meta.fuelMl||old.condition!==meta.condition||old.ceiling!==meta.ceiling||old.outputW!==meta.outputW){
  // Cosmetic telemetry is not a geometry/material change; leave action rev
  // intact while the engine runs down. Actual switches/refills are revisions.
  w.geo!.changes[generatorKey].generator=meta
 }
}
function actualGenerator(w:World){
 const v=installed(w)
 if(!v||!w.geo)return
 const old=generatorPublic(w)
 if(old)return {v,where:old.where}
 if(trackedFailures.has(w))return
 // A previous save could have the real item installed, but no outdoor node.
 // Adopt it once, switched off. If no legal site exists, return the very
 // same generator to a reachable old base point, never duplicate it.
 const a=w.sites[0].outside,q=a&&generatorPlacement(w,{...a,level:0})
 if(q){v.active=false;touch(w.store!,v);publish(w,q,v,0,true);return {v,where:q}}
 trackedFailures.add(w)
 const at=a??w.sites[0]
 if(!move(w.store!,v,ground(w.store!,at,'Генератор прежней базы')).code){
  v.active=false;delete w.store!.equipment.power_15;touch(w.store!,v);rollDrops(w)
 }
}
export function nearGenerator(w:World,id:string){
 const p=w.players[id],g=generatorPublic(w)
 return !!p&&!!g&&!p.level&&!p.track&&distance(p,g.where)<=1.4&&visible(w,p,g.where,false)
}
export function installGenerator(w:World,id:string,v:Thing){
 const s=w.store!,p=w.players[id]
 if(!w.geo||!p||p.level||p.track||rootOf(s,v).owner!==id||v.definitionId!=='power_15')return 'NO_ACCESS'
 if(v.durability<=0)return 'BROKEN'
 if(installed(w))return 'Генератор уже смонтирован'
 const q=generatorPlacement(w,p)
 if(!q||distance(p,q)>1.4)return 'Найдите свободное место снаружи рядом с базой'
 const dest=s.roots['home/power']
 if(!dest)return 'NO_ACCESS'
 const result=move(s,v,dest)
 if(result.code)return result.code
 v.active=false;touch(s,v);s.equipment.power_15=v.id
 publish(w,q,v,0,true)
 refresh(w,id);rollDrops(w)
 return ''
}
export function fuelGenerator(w:World,id:string,v:Thing){
 const s=w.store!,g=actualGenerator(w)
 if(!g||!nearGenerator(w,id))return 'Подойдите к установленному генератору'
 if(g.v.active)return 'Сначала остановите генератор'
 if(v.fluid?.type!=='garage_09'||rootOf(s,v).owner!==id)return 'Нужен игровой дизель'
 const amount=Math.min(v.fluid.ml,1000,Math.floor(tankMl-s.van.diesel))
 if(amount<1||!drain(s,v,amount))return 'NO_VOLUME'
 s.van.diesel+=amount
 publish(w,g.where,g.v,0,true)
 return ''
}
export function switchGenerator(w:World,id:string,running:boolean){
 const g=actualGenerator(w),s=w.store!
 if(!g||!nearGenerator(w,id)||!!g.v.active===running)return 'NO_ACCESS'
 if(!freeHands(w.players[id]))return 'NEED_HANDS'
 if(running&&(!w.power||!s.items[s.equipment.power_05]||s.van.diesel<=0||g.v.durability<=0||!safePlace(w,g.where)))
  return 'Нужен исправный внешний генератор, дизель и подключённый блок'
 g.v.active=running;touch(s,g.v);publish(w,g.where,g.v,0,true)
 notify(w,id,running?'Генератор запущен':'Генератор остановлен')
 return ''
}
export function maintainGenerator(w:World,id:string){
 const s=w.store!,g=actualGenerator(w),p=w.players[id]
 if(!g||!nearGenerator(w,id)||g.v.active)return 'NO_ACCESS'
 if(!freeHands(p))return 'NEED_HANDS'
 const tool=carrying(s,id,'tools_04'),material=carrying(s,id,'salvage_16'),limit=g.v.maxDurability??100
 if(g.v.durability>=limit-1)return 'NO_NEED'
 if(!tool||tool.durability<=0||!material)return 'Нужны игровой ключ и смазка'
 const old=g.v.durability
 if(!consume(s,material,1))return 'NO_STOCK'
 g.v.durability=Math.min(limit,old+8);wear(s,tool,1);touch(s,g.v)
 publish(w,g.where,g.v,0,true);refresh(w,id)
 practice(w,id,{skill:'mechanics',op:'generator-service',object:g.v.id,source:'Обслужен генератор',kind:old<35?'expert':undefined})
 notify(w,id,'Ресурс генератора '+Math.round(g.v.durability)+'%')
 return ''
}
export function removeGenerator(w:World,id:string){
 const s=w.store!,g=actualGenerator(w)
 if(!g||!nearGenerator(w,id)||g.v.active||s.van.diesel>0)return 'NO_ACCESS'
 if(!freeHands(w.players[id]))return 'NEED_HANDS'
 const result=move(s,g.v,ground(s,g.where,'Снятый генератор'))
 if(result.code)return result.code
 delete s.equipment.power_15
 change(w,generatorKey,{generator:undefined})
 refresh(w,id);rollDrops(w);notify(w,id,'Генератор снят · на земле')
 return ''
}
/** Called once per authoritative game tick, not once per player. Returns
 * true only when it has handled this tick's original reserve-block demand. */
export function advanceGenerator(w:World,load:number){
 if(!w.geo||!w.store?.equipment.power_15)return false
 const g=actualGenerator(w),s=w.store!
 if(!g||!g.v.active)return false
 if(!w.power||!s.items[s.equipment.power_05]||s.van.diesel<=0||g.v.durability<=0){
  g.v.active=false;touch(s,g.v);publish(w,g.where,g.v,0,true);return false
 }
 const old=Math.ceil(g.v.durability),next=generatorEnergy(w.charge,s.van.diesel,g.v.durability,load,conditions(w).rain)
 w.charge=next.charge;s.van.diesel=next.fuel;g.v.durability=next.durability;g.v.active=next.running
 if(old!==Math.ceil(g.v.durability)||!next.running)touch(s,g.v)
 if(!next.running)publish(w,g.where,g.v,0,true)
 else if(w.t%20===0)publish(w,g.where,g.v,next.outputW)
 return true
}
