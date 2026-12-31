import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,ground,updateCarry,owned,onFoot} from '../inventory/actors.ts'
import {issue,touch,rootOf} from '../inventory/ledger.ts'
export function cartFixture(ids:string[]){
 const scene=buildScene('training'),world=district('training',scene),[owner,partner]=ids
 world.mobs=[]
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);Object.assign(world.players[id],onFoot(world.players[owner]));readyActor(world,id)}
 const s=world.store!,p=world.players[owner],donorBin=ground(s,p,'Донорская тележка'),repairBin=ground(s,p,'Грузовая тележка')
 const donor=issue(s,donorBin,'carry_12'),cart=issue(s,repairBin,'carry_12'),cargo=issue(s,cart,'pantry_07',2)
 donor.durability=82;cart.durability=30;touch(s,donor,cart)
 const tool=owned(s,owner,'tools_04').sort((a,b)=>a.id.localeCompare(b.id,'en'))[0]??grant(world,owner,'tools_04'),fasteners=grant(world,owner,'salvage_12',2),peerTool=owned(s,partner,'tools_04')[0]??grant(world,partner,'tools_04')
 for(const [v,id] of [[tool,owner],[fasteners,owner],[peerTool,partner]] as const)assert.equal(rootOf(s,v).owner,id)
 updateCarry(world);assert.equal(p.carry.hands,0);assert.equal(world.players[partner].carry.hands,0)
 return {world,scene,s,p,owner,partner,donor,cart,cargo,tool,fasteners,peerTool,donorBin,repairBin}
}
