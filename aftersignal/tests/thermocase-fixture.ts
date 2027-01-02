import assert from 'node:assert/strict'
import {fridgeFixture} from './refrigerator-fixture.ts'
import {grant,updateCarry} from '../inventory/actors.ts'
import {issue,rootOf,touch,verify} from '../inventory/ledger.ts'
/** Ordinary finite fictional items in an isolated actual mapped kitchen.
 * No unique campaign sample, no new stock or simulated medical effects. */
export function thermocaseFixture(ids:string[],charge=100){
 const f=fridgeFixture(ids),w=f.world,s=w.store!,holder=f.partner,observer=f.owner
 const box=grant(w,holder,'clinic_05');assert.equal(rootOf(s,box).owner,holder);assert(!box.bound&&!box.sealed)
 const ice=issue(s,box,'clinic_06',1,w.t),sample=issue(s,box,'clinic_12',1,w.t)
 ice.charge=charge;touch(s,ice);updateCarry(w);assert(verify(s))
 return {...f,holder,observer,box,ice,sample}
}
