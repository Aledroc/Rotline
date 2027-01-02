import test from 'node:test'
import assert from 'node:assert/strict'
import {poweredWorkshopFixture} from './powered-workshop-fixture.ts'
import {beginInventory,advanceInventory,stopInventory,ref,validRequest,byCommand} from '../inventory/commands.ts'
import {bin,move,rootOf,touch,verify,issue,consume} from '../inventory/ledger.ts'
import {ground,personal,refresh,rollDrops} from '../inventory/actors.ts'
import {view,reachables} from '../inventory/access.ts'
import {workshopPowerView} from '../inventory/workshop-power.ts'
import {workshopWatts,workshopWhPerTick,poweredCartRecipe} from '../inventory/workshop-power-state.ts'
import {workTime} from '../characters/growth.ts'
import {recipes} from '../inventory/recipes.ts'
import type {Request,Thing} from '../inventory/model.ts'
import {restore} from '../persistence.ts'

test('actual Vaduz workbench: finite elapsed charge, cancellation and move, exclusive source, same repair and restart',()=>{
 const f=poweredWorkshopFixture(['a','b']),{w,s,scene,a,b,owner,peer,cart,cargo,peerCart,block,tool,wheel,fasteners}=f
 const power=(id:string)=>{const ctx=reachables(w,id);return workshopPowerView(w,id,ctx.roots,ctx.allowed)}
 let n=0
 const request=(id:string,target:Thing,option=poweredCartRecipe as string):Request=>({v:1,type:'Craft',option,itemId:target.id,itemRev:target.rev,from:ref(bin(s,target.parent)!),...(option===poweredCartRecipe?{other:ref(block),to:ref(rootOf(s,block))}:{}),commandId:'bench-'+(++n),inputSeq:n})
 const close=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-8,JSON.stringify({x,y}))
 const steps=(ticks:number,id=owner)=>{let r;for(let i=0;i<ticks;i++){w.t++;r=advanceInventory(w,id,false)??r}return r}
 const active=(id:string)=>{const job=w.players[id].packing;assert.ok(job);return job}
 const preserved=()=>{assert.equal(cart.durability,30);assert.ok(s.items[wheel.id]);assert.equal(fasteners.count,2);assert.equal(s.items[cargo.id].parent,cart.id)}
 const initial=block.charge,manualTicks=Math.ceil(workTime(a,'mechanics',recipes.cartRepair.ms)/50),enabledTicks=Math.ceil(workTime(a,'mechanics',recipes.cartRepairPowered.ms)/50),initialTool=tool.durability
 assert.equal(recipes.cartRepair.ms,14000);assert.equal(recipes.cartRepairPowered.ms,9000);assert.ok(enabledTicks<manualTicks);assert.equal(power(owner)?.watts,workshopWatts);close(power(owner)!.wh,enabledTicks*workshopWhPerTick)
 const stale=request(owner,cart);touch(s,rootOf(s,block));assert.equal(beginInventory(w,owner,stale)!.code,'STALE_CONTAINER');close(block.charge,initial);preserved()
 const unsupported={...request(owner,cart,'cartRepair'),other:ref(block),to:ref(rootOf(s,block))};assert.equal(validRequest(unsupported),false)
 assert.ok(validRequest(request(owner,cart)));assert.equal(beginInventory(w,owner,request(owner,cart)),undefined);assert.equal(a.packing!.until-a.packing!.start,enabledTicks)
 assert.match(view(w,peer).craftPower!.reason!,/занят/);assert.match(beginInventory(w,peer,request(peer,peerCart))!.message,/занят/);assert.equal(b.packing,undefined)
 steps(31);close(block.charge,initial-31*workshopWhPerTick);const cancelled=stopInventory(w,owner)!;assert.equal(cancelled.code,'INTERRUPTED');const partial=block.charge;preserved();assert.equal(tool.durability,initialTool)
 const second=request(owner,cart);assert.equal(beginInventory(w,owner,second),undefined);steps(13)
 const beforeMove=block.charge
 const take=():Request=>({v:1,type:'Retrieve',commandId:'bench-'+(++n),inputSeq:n,from:ref(rootOf(s,block)),itemId:block.id,itemRev:block.rev,count:1})
 const outdated=take();outdated.from.rev--;assert.equal(beginInventory(w,peer,outdated)!.code,'STALE_CONTAINER');assert.ok(a.packing);close(block.charge,beforeMove)
 // Physical capacity denial never disconnects the other worker.
 const hands=personal(s,peer,'hands'),obstacle=issue(s,hands,'power_05');refresh(w,peer);assert.equal(b.carry.hands,2);const overloaded=take();const denial=beginInventory(w,peer,overloaded)!;assert.ok(denial.code!=='OK');assert.ok(a.packing);close(block.charge,beforeMove);assert.ok(consume(s,obstacle));refresh(w,peer)
 const accepted=take();assert.equal(beginInventory(w,peer,accepted),undefined);assert.equal(a.packing,undefined)
 assert.match(byCommand(s,owner,second.commandId)!.message,/Питание верстака прервано/)
 assert.equal(rootOf(s,block).owner,undefined,'unplug does not teleport the block before actual timed pickup')
 const pickup=active(peer),moved=steps(pickup.until-pickup.start,peer)!;assert.equal(moved.code,'OK');close(block.charge,beforeMove);assert.equal(rootOf(s,block).owner,peer);preserved()
 assert.ok(!power(owner)?.source);assert.equal(move(s,block,ground(s,f.peerAt,'Резервный блок после переноса')).code,'');rollDrops(w);refresh(w,peer)
 block.charge=1;touch(s,block);assert.match(power(owner)!.reason!,/Недостаточно/);assert.match(beginInventory(w,owner,request(owner,cart))!.message,/Недостаточно/);close(block.charge,1);preserved()
 // Isolated fixture reset of the same block for the successful branch,
 // not a real charging action; native game never mutates its charge.
 block.charge=beforeMove;touch(s,block)
 const manual=request(owner,cart,'cartRepair');assert.equal(beginInventory(w,owner,manual),undefined);const manualWork=active(owner);assert.equal(manualWork.until-manualWork.start,manualTicks);stopInventory(w,owner);close(block.charge,beforeMove);preserved()
 assert.equal(beginInventory(w,owner,request(owner,cart)),undefined);const success=steps(enabledTicks)!;assert.equal(success.code,'OK');assert.equal(success.itemId,cart.id);close(block.charge,beforeMove-enabledTicks*workshopWhPerTick)
 assert.equal(cart.durability,82);assert.equal(s.items[cargo.id].parent,cart.id);assert.equal(s.items[wheel.id],undefined);assert.equal(s.items[fasteners.id],undefined);assert.equal(tool.durability,initialTool-2);assert.ok(verify(s))
 const saved=restore(structuredClone(w),w.region,scene);assert.equal(saved.players.a.packing,undefined);assert.equal(saved.store!.items[cart.id].durability,82);assert.equal(saved.store!.items[cargo.id].parent,cart.id);assert.equal(saved.store!.items[block.id].charge,block.charge);assert.equal(saved.store!.items[wheel.id],undefined);assert.ok(verify(saved.store!))
 console.log('ROTLINE_POWERED_WORKSHOP_FOCUS '+JSON.stringify({bench:f.bench.id,manualTicks,enabledTicks,watts:workshopWatts,initial,partial,beforeMove,complete:block.charge,spent:enabledTicks*workshopWhPerTick,source:block.id,cart:cart.id,cargo:cargo.id,condition:cart.durability,exclusive:true,manualExact:true,restart:true}))
})
