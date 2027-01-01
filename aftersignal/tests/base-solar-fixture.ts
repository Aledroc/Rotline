import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,rollDrops,updateCarry} from '../inventory/actors.ts'
import {rootOf,touch} from '../inventory/ledger.ts'
import {solarPlacement,sampleSolar} from '../inventory/solar-panel.ts'
import {solarObject} from '../inventory/solar-panel-state.ts'
import {planAt} from '../worldgen/scene.ts'
import type {Root,Thing} from '../inventory/model.ts'
export const midday=((1440+720)-1100)*50
export function actualSolarWorld(ids:readonly string[]){
 const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene);w.mobs=[];for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}
 w.t=midday;w.settlement.day={tempC:22,rain:0,windX:.1,windY:0};const s=w.store!,actor=w.players[ids[0]],base=w.sites[0].outside!
 const dummy={definitionId:'power_16',durability:100,dirt:0} as Thing
 let chosen:NonNullable<ReturnType<typeof solarPlacement>>|undefined,at:typeof actor|{x:number,y:number,level:number}|undefined,peer:{x:number,y:number,level:number}|undefined,shaded:NonNullable<ReturnType<typeof solarPlacement>>|undefined
 const sample=(pose:NonNullable<ReturnType<typeof solarPlacement>>)=>{const probe={where:pose.where,solar:{yaw:pose.yaw,sampled:w.t,published:w.t,pendingWh:0,pendingDirt:0,pendingSnow:0,watts:0,shade:0,cloud:0,snow:0}} as Root;sampleSolar(w,probe,dummy);return probe.solar!}
 scan:for(let radius=2;radius<=36;radius+=.5)for(let i=0;i<32;i++){
  const angle=i*Math.PI/16,p={x:base.x+radius*Math.cos(angle),y:base.y+radius*Math.sin(angle),level:0};if(!clear(w,p)||planAt(scene,p))continue;Object.assign(actor,p);const placement=solarPlacement(w,ids[0]);if(!placement)continue
  const sun=sample(placement);if(sun.shade>0&&!shaded)shaded=placement
  if(!chosen&&sun.shade===0&&sun.watts>175)for(const off of [1.1,1.2,1.3])for(let n=0;n<16;n++){const q={x:placement.where.x+off*Math.cos(n*Math.PI/8),y:placement.where.y+off*Math.sin(n*Math.PI/8),level:0};if(!clear(w,q)||planAt(scene,q)||!visible(w,q,placement.where,false)||Math.hypot(q.x-p.x,q.y-p.y)<.8)continue;chosen=placement;at={...p};peer=q;break}
  if(chosen&&peer&&shaded)break scan
 }
 assert.ok(chosen&&at&&peer&&shaded,'actual clear and physically shaded Vaduz sites')
 Object.assign(actor,at);if(ids[1])Object.assign(w.players[ids[1]],peer)
 const panel=grant(w,ids[0],'power_16'),block=grant(w,ids[1]??ids[0],'power_05');assert.equal(rootOf(s,panel).owner,ids[0]);assert.equal(rootOf(s,block).owner,ids[1]??ids[0]);block.charge=100;touch(s,block);rollDrops(w);updateCarry(w)
 return {w,s,scene,actor,at:{x:actor.x,y:actor.y,level:0},peer,chosen,shaded,panel,block,sample}
}
