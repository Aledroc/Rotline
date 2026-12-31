import assert from 'node:assert/strict'
import test from 'node:test'
import {grant,owned,refresh,personal} from '../inventory/actors.ts'
import {bin,load,mass,move,pour,verify,touch} from '../inventory/ledger.ts'
import {ref,beginInventory,advanceInventory,stopInventory} from '../inventory/commands.ts'
import type {Request,Thing} from '../inventory/model.ts'
import {restore} from '../persistence.ts'
import {ward,scene} from './ward.ts'
import {refill} from '../inventory/care.ts'
test('Packed food: exact inputs and same jar, unchanged total mass, two real portions, no fill while packed',()=>{
 const {w,s,p,q}=ward(2,'ration-test')
 const jar=grant(w,'p','kitchen_12');grant(w,'p','pantry_07',2);grant(w,'p','snack_01')
 const count=(id:string,d:string)=>owned(s,id,d).reduce((a,v)=>a+v.count,0),food=count('p','pantry_07'),nuts=count('p','snack_01'),weight=load(s,'p')
 let seq=0
 const cmd=(v:Thing,type:Request['type'],option?:string):Request=>({v:1,type,option,itemId:v.id,itemRev:v.rev,from:ref(bin(s,v.parent)!),commandId:'ration-'+(++seq),inputSeq:seq})
 beginInventory(w,'p',cmd(jar,'Craft','ration'));assert.ok(p.packing?.craft);stopInventory(w,'p')
 assert.equal(count('p','pantry_07'),food);assert.equal(count('p','snack_01'),nuts)
 beginInventory(w,'p',cmd(jar,'Craft','ration'));assert.ok(p.packing);w.t=p.packing!.until
 const done=advanceInventory(w,'p',false);assert.equal(done?.code,'OK');assert.equal(done?.itemId,jar.id)
 assert.equal(jar.ration,2);assert.equal(count('p','pantry_07'),food-2);assert.equal(count('p','snack_01'),nuts-1)
 assert.equal(load(s,'p'),weight);assert.equal(mass(s,jar),660);assert.equal(refill(w,'p',jar),'INCOMPATIBLE')
 const water=owned(s,'p').find(v=>v.fluid)!;assert.equal(pour(s,water,jar,20),'INCOMPATIBLE')
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.equal(saved.store!.items[jar.id].ration,2);assert.ok(verify(saved.store!))
 p.food=20;beginInventory(w,'p',cmd(jar,'UseItem'));assert.ok(p.packing);w.t=p.packing!.until
 assert.equal(advanceInventory(w,'p',false)?.code,'OK');assert.equal(jar.ration,1);assert.equal(p.food,44);assert.equal(mass(s,jar),485)
 assert.equal(move(s,jar,personal(s,'q','pocket')).code,'');refresh(w,'p');refresh(w,'q')
 q.food=16;beginInventory(w,'q',cmd(jar,'UseItem'));assert.ok(q.packing);w.t=q.packing!.until
 assert.equal(advanceInventory(w,'q',false)?.code,'OK');assert.equal(jar.ration,undefined);assert.equal(q.food,40);assert.equal(mass(s,jar),310)
 assert.ok(s.items[jar.id]);assert.ok(verify(s))
})
