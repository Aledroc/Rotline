import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,ground,rollDrops,updateCarry} from '../inventory/actors.ts'
import {issue,touch} from '../inventory/ledger.ts'
import {largeRainPlacement} from '../inventory/rain-collector.ts'
import {planAt} from '../worldgen/scene.ts'
export function actualRainWorld(ids:readonly string[]){
 const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene);w.mobs=[];for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}
 // Actual imported terrain/roads/walls. Sustained rain is EXPLICIT deterministic
 // test weather; real native server game ticks produce all physical water.
 w.settlement.day={tempC:20,rain:1,windX:.3,windY:.1};const s=w.store!,actor=w.players[ids[0]],base=w.sites[0].outside!
 let chosen:ReturnType<typeof largeRainPlacement>,peer:{x:number,y:number,level:number}|undefined
 scan:for(let radius=2;radius<=19;radius+=.5)for(let i=0;i<32;i++){
  const a=i*Math.PI/16,p={x:base.x+radius*Math.cos(a),y:base.y+radius*Math.sin(a),level:0};if(!clear(w,p)||planAt(scene,p))continue;Object.assign(actor,p);const placement=largeRainPlacement(w,ids[0]);if(!placement)continue
  for(const off of [1.1,1.2,1.3])for(let n=0;n<16;n++){const q={x:placement.where.x+off*Math.cos(n*Math.PI/8),y:placement.where.y+off*Math.sin(n*Math.PI/8),level:0};if(!clear(w,q)||planAt(scene,q)||!visible(w,q,placement.where,false)||Math.hypot(q.x-p.x,q.y-p.y)<.8)continue;chosen=placement;peer=q;break scan}
 }
 assert.ok(chosen&&peer,'actual open Vaduz site for two people');if(ids[1])Object.assign(w.players[ids[1]],peer)
 const stock=ground(s,actor,'Материалы дождесборника'),metal=[issue(s,stock,'build_04'),issue(s,stock,'build_04')],boards=[issue(s,stock,'build_01'),issue(s,stock,'build_01')],tarp=issue(s,stock,'build_13'),screen=issue(s,stock,'build_05'),tube=grant(w,ids[0],'salvage_13'),seal=grant(w,ids[0],'salvage_14'),nails=grant(w,ids[0],'build_06',4),hammer=grant(w,ids[0],'tools_01')
 const bottle=ids[1]?grant(w,ids[1],'drink_01'):grant(w,ids[0],'drink_01'),filter=grant(w,ids[1]??ids[0],'camp_08'),bucket=grant(w,ids[1]??ids[0],'camp_07');delete bottle.fluid;touch(s,bottle);rollDrops(w);updateCarry(w)
 return {w,s,scene,actor,at:{x:actor.x,y:actor.y,level:0},peer,chosen,stock,metal,boards,tarp,screen,tube,seal,nails,hammer,bottle,filter,bucket}
}
