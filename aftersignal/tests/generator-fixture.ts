import assert from 'node:assert/strict'
import {distance} from '../worldgen/spatial.ts'
import {planAt,sceneOf,waterAt} from '../worldgen/scene.ts'
import {clear,type World} from '../sim.ts'
import {generatorPlacement} from '../inventory/generator.ts'
import {grant} from '../inventory/actors.ts'
import {fluid,touch,rootOf} from '../inventory/ledger.ts'
import {install} from '../inventory/state.ts'

/** Actual saved initial battery/loads and two real carried supplies. No
 * generator, gasoline output, free diesel or artificial completion. */
export function generatorFixture(w:World,ids:[string,string]){
 const s=w.store!,[a,b]=ids,p=w.players[a],q=w.players[b],base=w.sites[0],scene=sceneOf(w)!
 assert.ok(base.outside)
 const battery=grant(w,b,'power_05')
 battery.charge=100;touch(s,battery)
 Object.assign(q,{x:base.x,y:base.y,level:0})
 assert.equal(install(w,b,battery),'')
 w.fridge=true;w.radio=true;w.lamps=true
 const machine=grant(w,a,'power_15'),bucket=grant(w,b,'camp_07')
 bucket.fluid=fluid('garage_09',2000);touch(s,bucket)
 const grease=grant(w,b,'salvage_16')
 machine.durability=88;touch(s,machine)
 assert.equal(rootOf(s,machine).owner,a);assert.equal(rootOf(s,bucket).owner,b)
 assert.equal(rootOf(s,grease).owner,b)
 let here,where
 for(let y=-4;y<=4&&!here;y++)for(let x=-4;x<=4&&!here;x++){
  const p={x:base.outside!.x+x,y:base.outside!.y+y,level:0}
  if(!clear(w,p)||planAt(scene,p)||waterAt(scene,p))continue
  const slot=generatorPlacement(w,p)
  if(slot&&distance(p,slot)<=1.4){here=p;where=slot}
 }
 assert.ok(here&&where,'actual legal outside placement')
 Object.assign(p,here);Object.assign(q,here)
 return {machine,bucket,battery,grease,where,here}
}
