import assert from 'node:assert/strict'
import test from 'node:test'
import {grant,carrying,updateCarry} from '../inventory/actors.ts'
import {bin,move,verify,touch,rootOf} from '../inventory/ledger.ts'
import {beginInventory,advanceInventory,stopInventory,ref} from '../inventory/commands.ts'
import type {Request,Thing} from '../inventory/model.ts'
import {restore} from '../persistence.ts'
import {ward,scene} from './ward.ts'

test('Ремесло: точные личные стопки, отмена, один результат, ремонт и восстановление',()=>{
 const {w,s,p}=ward(2,'craft')
 const rags=[grant(w,'p','salvage_01',2),grant(w,'p','salvage_01',2)],thread=grant(w,'p','salvage_02',2),needle=grant(w,'p','salvage_03'),jacket=grant(w,'p','wear_09')
 assert.equal(move(s,jacket,carrying(s,'p','carry_01')!).code,'');jacket.durability=50;touch(s,jacket);updateCarry(w)
 const count=()=>rags.reduce((sum,v)=>sum+(s.items[v.id]?.count??0),0)
 let seq=0
 const request=(option:string,anchor:Thing):Request=>({v:1,type:'Craft',option,itemId:anchor.id,itemRev:anchor.rev,from:ref(bin(s,anchor.parent)!),commandId:'craft-'+(++seq),inputSeq:seq})
 assert.notEqual(beginInventory(w,'q',request('curtain',needle))?.code,'OK')
 beginInventory(w,'p',request('curtain',needle));assert.ok(p.packing?.craft);assert.equal(count(),4)
 stopInventory(w,'p');assert.equal(count(),4);assert.equal(thread.count,2)
 const c=request('curtain',needle);beginInventory(w,'p',c);assert.ok(p.packing)
 w.t=p.packing!.until;const result=advanceInventory(w,'p',false);assert.equal(result?.code,'OK')
 assert.equal(count(),1);assert.equal(thread.count,1);assert.equal(needle.count,1)
 const curtain=s.items[result!.itemId!];assert.equal(curtain.definitionId,'home_03');assert.equal(rootOf(s,curtain).owner,'p')
 assert.equal(beginInventory(w,'p',c)?.itemId,curtain.id);assert.equal(count(),1)
 beginInventory(w,'p',request('jacket',jacket));assert.ok(p.packing)
 w.t=p.packing!.until;assert.equal(advanceInventory(w,'p',false)?.code,'OK');assert.equal(jacket.durability,68)
 assert.equal(count(),0);assert.equal(s.items[thread.id],undefined);assert.equal(s.items[needle.id].count,1)
 assert.equal(beginInventory(w,'p',request('curtain',needle))?.code.startsWith('Не хватает'),true)
 assert.ok(verify(s));const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.ok(verify(saved.store!))
 assert.equal(saved.store!.items[curtain.id].definitionId,'home_03');assert.equal(saved.store!.items[jacket.id].durability,68)
})
