import test from 'node:test'
import assert from 'node:assert/strict'
import {thermocaseFixture} from './thermocase-fixture.ts'
import {beginInventory,advanceInventory,stopInventory,ref} from '../inventory/commands.ts'
import {decay} from '../inventory/climate.ts'
import {bin,verify} from '../inventory/ledger.ts'
import {view} from '../inventory/access.ts'
import {restore} from '../persistence.ts'
import {tickHour} from '../inventory/catalog.ts'
import type {Request} from '../inventory/model.ts'
const close=(a:number,b:number,tol=1e-7)=>assert(Math.abs(a-b)<tol,JSON.stringify({a,b,tol}))
test('Actual ordinary thermocase latch charges only real sealed elapsed ticks: exact six game hours, same physical age/IDs, cancel and restart',()=>{
 const {world:w,scene,holder,observer,box,ice,sample}=thermocaseFixture(['a','b']),s=w.store!,p=w.players[holder]
 const ids=box.contents.slice(),born=sample.born;let seq=0
 const start=()=>{const c:Request={v:1,type:'Unseal',commandId:'case-'+(++seq),inputSeq:seq,from:ref(bin(s,box.parent)!),itemId:box.id,itemRev:box.rev};assert(!beginInventory(w,holder,c)&&p.packing)}
 const toggle=()=>{start();w.t=p.packing!.until;const r=advanceInventory(w,holder,false);assert.equal(r?.code,'OK');assert.equal(box.cooled,w.t);return {t:w.t,charge:ice.charge,warm:sample.warm,aged:sample.aged}}
 const first=toggle();assert(box.sealed);close(first.charge,100)
 w.t+=9000;decay(w);close(ice.charge,50);assert.equal(sample.tempC,4);close(sample.warm-first.warm,1800)
 const opened=toggle();assert(!box.sealed);close(first.charge-opened.charge,(opened.t-first.t)/180)
 // A real canceled close cannot update the latch or consume cold.
 start();const cancel=stopInventory(w,holder);assert.equal(cancel?.code,'INTERRUPTED');assert(!box.sealed&&box.cooled===opened.t);close(ice.charge,opened.charge)
 w.t+=3000;decay(w);close(ice.charge,opened.charge);assert.equal(sample.tempC,20)
 const resealed=toggle();assert(box.sealed);close(resealed.charge,opened.charge);close(resealed.warm-opened.warm,resealed.aged-opened.aged)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene),ss=saved.store!,same=ss.items[box.id],cell=ss.items[ice.id],lot=ss.items[sample.id]
 assert(same.sealed&&same.cooled===resealed.t&&lot.born===born);close(cell.charge,resealed.charge);assert.deepEqual(same.contents,ids)
 assert(!view(w,observer).items.some(v=>ids.includes(v.id)||v.id===box.id))
 const remaining=Math.round(resealed.charge*180);assert.equal(opened.t-first.t+remaining,6*tickHour)
 saved.t+=remaining;decay(saved);close(cell.charge,0);assert.equal(lot.tempC,4);close(lot.warm-resealed.warm,remaining*.2)
 saved.t+=180;decay(saved);assert.equal(lot.tempC,20);close(lot.warm-resealed.warm,remaining*.2+180);assert.equal(lot.born,born);assert.equal(lot.parent,box.id);assert.deepEqual(same.contents,ids);assert(verify(ss))
 console.log('ROTLINE_ACTUAL_CASE_LATCH '+JSON.stringify({case:box.id,ice:ice.id,lot:sample.id,sealedTicks:opened.t-first.t+remaining,openTicks:resealed.t-opened.t,chargeStart:first.charge,chargeOpen:opened.charge,chargeReseal:resealed.charge,remaining,chargeExhausted:cell.charge,warmAtOpen:opened.warm,warmAtReseal:resealed.warm,warmAfter:lot.warm,born,cancel:true,restart:true,sameIds:true,observerPrivate:true}))
})
