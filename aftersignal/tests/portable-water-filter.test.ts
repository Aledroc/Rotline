import test from 'node:test'
import assert from 'node:assert/strict'
import {portableFilterWorld} from './water-filter-fixture.ts'
import {beginInventory,advanceInventory,ref} from '../inventory/commands.ts'
import {conditionResource,filterCapacityMl,filterRemaining,filterDurationMs} from '../inventory/water-filter-state.ts'
import {bin,fluid,issue,pour,touch,verify} from '../inventory/ledger.ts'
import {personal,refresh,rollDrops,updateCarry} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import type {Request,Thing} from '../inventory/model.ts'
let n=0
function request(s:ReturnType<typeof portableFilterWorld>['s'],v:Thing,other:Thing,type:Request['type']='UseItem',count?:number):Request{
 return {v:1,type,commandId:'filter-'+ ++n,inputSeq:n,from:ref(bin(s,v.parent)!),itemId:v.id,itemRev:v.rev,other:ref(other),...(count?{count}:{})}
}
test('real finite 4 L per game hour, conservation, cancellation, stale peer transfer, replacement and exact durable state',()=>{
 const {w,s,scene,filter,donor,own,shared,empty,stock}=portableFilterWorld(['owner','peer'])
 const a=w.players.owner,b=w.players.peer,run=(id:string,v:Thing,target:Thing)=>{
  const c=request(s,v,target);assert.equal(beginInventory(w,id,c),undefined)
  const job=w.players[id].packing!;assert.ok(job);w.t=job.until
  assert.equal(advanceInventory(w,id,false)?.code,'OK');return {c,job}
 }
 assert.equal(filterRemaining(filter),500);assert.equal(filterDurationMs(filter,own),18750)
 const cancel=request(s,filter,own);assert.equal(beginInventory(w,'owner',cancel),undefined);const interrupted=a.packing!;assert.equal(interrupted.until-interrupted.start,375)
 w.t=interrupted.until-1;assert.equal(advanceInventory(w,'owner',false),undefined);assert.equal(own.fluid!.quality,45);assert.equal(filterRemaining(filter),500)
 assert.equal(advanceInventory(w,'owner',true)?.code,'INTERRUPTED');assert.equal(own.fluid!.quality,45);assert.equal(filterRemaining(filter),500)
 const conflict=request(s,filter,shared);assert.equal(beginInventory(w,'owner',conflict),undefined)
 const end=a.packing!.until;assert.equal(beginInventory(w,'peer',request(s,shared,empty,'Pour',100)),undefined);w.t=b.packing!.until;assert.equal(advanceInventory(w,'peer',false)?.code,'OK')
 assert.equal(shared.fluid!.ml,400);assert.equal(empty.fluid!.ml,100);w.t=end
 assert.equal(advanceInventory(w,'owner',false)?.code,'STALE_CONTAINER');assert.equal(filterRemaining(filter),500);assert.equal(shared.fluid!.quality,45)
 const actual=run('owner',filter,own);assert.equal(actual.job.until-actual.job.start,375);assert.equal(own.fluid!.quality,100);assert.equal(own.fluid!.ml,500);assert.equal(filterRemaining(filter),0)
 const duplicate=beginInventory(w,'owner',actual.c);assert.equal(duplicate?.code,'OK');assert.equal(filterRemaining(filter),0)
 assert.match(beginInventory(w,'owner',request(s,filter,shared))?.message??'',/Картридж израсходован/)
 const beforeDonor=donor.id;run('owner',donor,filter);assert.equal(s.items[beforeDonor],undefined);assert.equal(filterRemaining(filter),filterCapacityMl)
 // Genuine 4 portable 1L portions, real finite water transfer into a clean
 // receiving vessel; exactly 3000 filtering ticks = one game hour.
 const thermos=issue(s,personal(s,'owner','overflow'),'camp_06'),technical=issue(s,stock,'camp_07'),clean=issue(s,stock,'camp_07')
 technical.fluid=fluid('drink_01',4000,45);delete thermos.fluid;delete clean.fluid;touch(s,technical,thermos,clean);refresh(w,'owner');rollDrops(w);updateCarry(w)
 const start=w.t
 for(let i=0;i<4;i++){assert.equal(pour(s,technical,thermos,1000),'');const {job}=run('owner',filter,thermos);assert.equal(job.until-job.start,750);assert.equal(thermos.fluid!.quality,100);assert.equal(pour(s,thermos,clean,1000),'')}
 assert.equal(w.t-start,3000);assert.equal(clean.fluid!.ml,4000);assert.equal(clean.fluid!.quality,100);assert.equal(technical.fluid,undefined);assert.equal(filterRemaining(filter),56000)
 const big=issue(s,stock,'camp_15');big.fluid=fluid('drink_01',80000,45);touch(s,big);rollDrops(w);assert.match(beginInventory(w,'owner',request(s,filter,big))?.message??'',/сборника|переносную/)
 const staleLegacy=issue(s,personal(s,'owner','overflow'),'camp_08');staleLegacy.durability=37;delete staleLegacy.filterMl;touch(s,staleLegacy)
 assert.ok(verify(s));const saved=restore(structuredClone(w),w.region,scene),r=saved.store!.items[filter.id],l=saved.store!.items[staleLegacy.id]
 assert.equal(r.filterMl,56000);assert.equal(l.filterMl,conditionResource(37));assert.equal(l.filterMl,22200);assert.equal(saved.store!.items[beforeDonor],undefined);assert.equal(saved.store!.items[clean.id].fluid!.ml,4000);assert.ok(verify(saved.store!))
 console.log('ROTLINE_PORTABLE_FILTER '+JSON.stringify({rateMl:4000,hourTicks:w.t-start,portionTicks:375,afterInitial:0,cartridge:60000,after4L:56000,legacy:22200,sharedStale:true,cancel:true,exactDonor:beforeDonor,exactRestart:true}))
})
