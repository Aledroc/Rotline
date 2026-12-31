import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {grant,personal,updateCarry} from '../inventory/actors.ts'
import {bin,compatible,mass,volume,move,rootOf,touch,verify} from '../inventory/ledger.ts'
import {beginInventory,advanceInventory,stopInventory,ref} from '../inventory/commands.ts'
import {ageStock,freshness,lifeOf} from '../inventory/climate.ts'
import {definition,tickHour} from '../inventory/catalog.ts'
import {dryable,driedHours} from '../inventory/preservation.ts'
import {restore} from '../persistence.ts'
import type {Request,Thing} from '../inventory/model.ts'

test('Сушёный запас · реальная порция, срок и возраст, отмена и тепло, передача/сохранение/еда без дублирования',()=>{
 const {w,s,p,q}=ward(2,'preservation')
 const pan=grant(w,'p','kitchen_02'),fruit=grant(w,'p','fresh_07',2),spoiled=grant(w,'p','fresh_08')
 fruit.warm=24*tickHour;spoiled.warm=96*tickHour;touch(s,fruit,spoiled)
 assert.ok(dryable(fruit));assert.ok(!dryable(spoiled));assert.equal(lifeOf(fruit),96)
 const beforeWeight=mass(s,fruit),beforeVolume=volume(s,fruit),beforeFood=definition(fruit.definitionId).food
 let seq=0
 const cmd=(v:Thing,type:Request['type']='Craft'):Request=>({v:1,type,option:type==='Craft'?'dryProduce':undefined,itemId:v.id,itemRev:v.rev,from:ref(bin(s,v.parent)!),commandId:'dry-'+(++seq),inputSeq:seq})
 assert.match(beginInventory(w,'p',cmd(fruit))!.message,/очаг/)
 s.spots=[{x:p.x,y:p.y,level:p.level,kind:'fire',until:w.t+5000}]
 assert.ok(beginInventory(w,'p',cmd(spoiled)))
 assert.equal(beginInventory(w,'p',cmd(fruit)),undefined);assert.ok(p.packing);stopInventory(w,'p');assert.equal(fruit.count,2);assert.equal(pan.durability,100)
 assert.equal(beginInventory(w,'p',cmd(fruit)),undefined);assert.ok(p.packing);w.t=p.packing!.until;s.spots=[]
 assert.match(advanceInventory(w,'p',false)!.message,/очаг/);assert.equal(fruit.count,2);assert.equal(pan.durability,100)
 s.spots=[{x:p.x,y:p.y,level:p.level,kind:'fire',until:w.t+5000}]
 assert.equal(beginInventory(w,'p',cmd(fruit)),undefined);assert.ok(p.packing);w.t=p.packing!.until
 const done=advanceInventory(w,'p',false)!;assert.equal(done.code,'OK');const dry=s.items[done.itemId!]!;assert.ok(dry.id!==fruit.id);assert.equal(dry.count,1);assert.equal(fruit.count,1);assert.equal(dry.preserved,'dried');assert.equal(dry.born,fruit.born);assert.equal(dry.aged,fruit.aged);assert.equal(dry.warm/driedHours,fruit.warm/96)
 assert.equal(mass(s,dry)+mass(s,fruit),beforeWeight);assert.equal(volume(s,dry)+volume(s,fruit),beforeVolume);assert.equal(definition(dry.definitionId).food,beforeFood);assert.equal(pan.durability,99.5)
 assert.equal(compatible(fruit,dry),false);assert.ok(beginInventory(w,'p',cmd(dry)));assert.equal(lifeOf(dry),240)
 w.t+=100*tickHour;ageStock(w,rootOf(s,dry),w.t,20);if(rootOf(s,dry)!==rootOf(s,fruit))ageStock(w,rootOf(s,fruit),w.t,20)
 assert.equal(freshness(fruit),'spoiled');assert.notEqual(freshness(dry),'spoiled');assert.ok(verify(s))
 assert.equal(move(s,dry,personal(s,'q','pocket')).code,'');updateCarry(w)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.ok(verify(saved.store!));assert.equal(saved.store!.items[dry.id].preserved,'dried');assert.equal(saved.store!.items[dry.id].warm,dry.warm);assert.equal(rootOf(saved.store!,saved.store!.items[dry.id]).owner,'q')
 q.food=20;assert.equal(beginInventory(w,'q',cmd(dry,'UseItem')),undefined);assert.ok(q.packing);w.t=q.packing!.until;assert.equal(advanceInventory(w,'q',false)?.code,'OK');assert.equal(q.food,20+beforeFood);assert.equal(s.items[dry.id],undefined);assert.ok(s.items[fruit.id]);assert.ok(verify(s))
 console.log('PRESERVATION',JSON.stringify({shelfHours:[96,240],ageFractionPreserved:true,after100Hours:[freshness(fruit),'still edible'],massPreserved:beforeWeight,volumePreserved:beforeVolume,food:beforeFood,tool:pan.durability}))
})
