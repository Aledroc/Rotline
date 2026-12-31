import assert from 'node:assert/strict'
import test from 'node:test'
import {grant,owned} from '../inventory/actors.ts'
import {beginInventory,advanceInventory,ref,stopInventory} from '../inventory/commands.ts'
import {bin,verify,touch,compatible} from '../inventory/ledger.ts'
import type {Request,Thing} from '../inventory/model.ts'
import {restore} from '../persistence.ts'
import {salvage} from '../inventory/service.ts'
import {ward,scene} from './ward.ts'

test('Вода, похлёбка и связь: фактический расход воды/овощей, еда, ремонт без бесплатного заряда',()=>{
 const {w,s,p}=ward(1,'cooking-recipes')
 const kettle=grant(w,'p','kitchen_11'),pot=grant(w,'p','kitchen_01'),water=grant(w,'p','drink_02'),veg=['fresh_01','fresh_02','fresh_03'].map(id=>grant(w,'p',id)),board=grant(w,'p','signal_09'),wire=grant(w,'p','salvage_10'),tool=grant(w,'p','tools_02'),radio=grant(w,'p','signal_01')
 for(const v of owned(s,'p'))if(v.id!==water.id&&v.fluid?.type.startsWith('drink_')){delete v.fluid;touch(s,v)}
 water.fluid!.quality=50;radio.durability=0;touch(s,water,radio)
 let seq=0
 const req=(type:Request['type'],option:string|undefined,v:Thing):Request=>({v:1,type,option,itemId:v.id,itemRev:v.rev,from:ref(bin(s,v.parent)!),commandId:'meal-'+(++seq),inputSeq:seq})
 const doIt=(option:string,v:Thing)=>{assert.equal(beginInventory(w,'p',req('Craft',option,v)),undefined);assert.ok(p.packing);w.t=p.packing!.until;const result=advanceInventory(w,'p',false);assert.equal(result?.code,'OK');return result!}
 assert.match(beginInventory(w,'p',req('Craft','boil',water))!.message,/очаг/)
 s.spots=[{x:p.x,y:p.y,level:p.level,kind:'fire',until:w.t+2000}]
 doIt('boil',water);assert.equal(water.fluid!.quality,100);assert.equal(water.fluid!.ml,1500);assert.ok(s.items[kettle.id])
 beginInventory(w,'p',req('Craft','stew',pot));assert.ok(p.packing);stopInventory(w,'p');assert.equal(water.fluid!.ml,1500);assert.ok(veg.every(v=>s.items[v.id]))
 const meal=s.items[doIt('stew',pot).itemId!];assert.equal(meal.meal,'stew');assert.equal(meal.count,4);assert.equal(meal.cooked,true);assert.equal(water.fluid!.ml,500);assert.ok(veg.every(v=>!s.items[v.id]));assert.ok(s.items[pot.id])
 const raw=grant(w,'p','fresh_01');assert.equal(compatible(raw,meal),false)
 p.food=25;beginInventory(w,'p',req('UseItem',undefined,meal));assert.ok(p.packing);w.t=p.packing!.until;assert.equal(advanceInventory(w,'p',false)?.code,'OK');assert.equal(meal.count,3);assert.ok(p.food>25);assert.equal(salvage(w,'p',meal),'INCOMPATIBLE');assert.equal(meal.count,3)
 const charge=radio.charge;doIt('receiver',radio);assert.equal(radio.durability,100);assert.equal(radio.charge,charge);assert.equal(s.items[board.id],undefined);assert.equal(s.items[wire.id],undefined);assert.ok(s.items[tool.id])
 assert.ok(verify(s));const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.ok(verify(saved.store!));assert.equal(saved.store!.items[meal.id].meal,'stew');assert.equal(saved.store!.items[meal.id].count,3);assert.equal(saved.store!.items[radio.id].durability,100)
})
