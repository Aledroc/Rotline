import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize} from '../interiors/supplies.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,ground,refresh,updateCarry} from '../inventory/actors.ts'
import {issue,fluid,touch,rootOf} from '../inventory/ledger.ts'
export function itemContextFixture(ids:string[]){
 const scene=buildScene('training'),world=district('training',scene),[owner,partner]=ids
 const room=floorOf(scene,scene.plans.get(world.sites[4].plan!)!)!,fixture=room.fixtures.find(v=>v.kind==='trolley'&&!v.binding)!
 world.mobs=[]
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);Object.assign(world.players[id],fixture.stand);readyActor(world,id)}
 const s=world.store!,bins=materialize(world,room,fixture)
 for(const b of bins){b.open=true;b.opened=true}
 const nearby=bins[0],shared=issue(s,nearby,'paper_02'),loot=issue(s,nearby,'paper_04'),cup=grant(world,owner,'kitchen_03')
 const dirty=grant(world,owner,'drink_01'),clean=grant(world,owner,'drink_01')
 dirty.fluid=fluid('drink_01',500,50);clean.fluid=fluid('drink_01',500,100)
 touch(s,dirty,clean)
 world.players[owner].water=30
 for(const v of [dirty,clean,cup])assert.equal(rootOf(s,v).owner,owner)
 updateCarry(world);refresh(world,owner)
 return {scene,world,nearby,owner,partner,shared,loot,cup,dirty,clean}
}
