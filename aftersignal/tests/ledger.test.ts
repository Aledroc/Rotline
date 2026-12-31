import test from 'node:test'
import assert from 'node:assert/strict'
import data from '../data.json' with {type:'json'}
import {validate} from '../inventory/schema.ts'
import {catalog,definition} from '../inventory/catalog.ts'
import {ledger,addRoot,issue,move,mass,pour,verify,load,combine,fluid,bin,touch} from '../inventory/ledger.ts'
import {stream} from '../worldgen/spatial.ts'

test('Контракт · 383 определения и оригинальные 40 строк, ошибки ссылок и единиц останавливают импорт',()=>{
 validate(data)
 assert.equal(catalog.size,383)
 for(const d of catalog.values()){
  assert.ok(d.massG>0&&d.volumeMl>0&&d.lengthMm>0&&d.value>0&&d.action)
  const s=ledger('shape'),root=addRoot(s,'store','ground','Пол')
  if(d.action==='refuel')continue
  const v=issue(s,root,d.id)
  assert.equal(mass(s,v),d.massG)
  assert.ok(verify(s))
 }
 assert.equal(data.items.length,40)
 for(const d of data.items)assert.deepEqual(definition(d.id).detail,d)
 for(const edit of [
  (d:typeof data)=>{d.items[0].massG=-100},
  (d:typeof data)=>{d.units.volumeMl='l'},
  (d:typeof data)=>{d.sites[0].guaranteed[0].def='water'},
  (d:typeof data)=>{d.items[0].accepts=['foo']},
  (d:typeof data)=>{d.catalog.push(d.catalog[0])},
  (d:typeof data)=>{d.loot[0].draws.reverse()}
 ]){
  const copy=structuredClone(data)
  edit(copy);assert.throws(()=>validate(copy))
 }
})
test('LOOT-03 · два уровня сумок, 300 из 500 мл, деление стопки, обратное слияние, петля',()=>{
 const s=ledger('third'),body=addRoot(s,'body','body','Одежда',{owner:'me'})
 const pack=issue(s,body,'carry_01')
 const small=issue(s,pack,'carry_03')
 const water=issue(s,small,'drink_01'),cup=issue(s,pack,'camp_06'),stack=issue(s,small,'med_01',5)
 const grams=load(s,'me')
 const untouched=JSON.stringify(s)
 assert.equal(move(s,pack,pack).code,'CYCLE')
 assert.equal(move(s,pack,small).code,'CYCLE')
 assert.equal(move(s,small,small).code,'CYCLE')
 assert.equal(move(s,stack,small,0).code,'BAD_COUNT')
 assert.equal(move(s,stack,small,-1).code,'BAD_COUNT')
 assert.equal(move(s,stack,small,2.1).code,'BAD_COUNT')
 assert.equal(pour(s,water,cup,501),'BAD_COUNT')
 assert.equal(JSON.stringify(s),untouched)
 assert.equal(pour(s,water,cup,300),'')
 assert.equal(water.fluid?.ml,200)
 assert.equal(cup.fluid?.ml,300)
 assert.equal(mass(s,water),230)
 assert.equal(load(s,'me'),grams)
 const split=move(s,stack,small,3)
 assert.equal(split.code,'')
 const other=s.items[split.id!]
 assert.notEqual(stack.id,other.id)
 assert.equal(stack.count,2);assert.equal(stack.count+other.count,5)
 assert.equal(load(s,'me'),grams)
 other.dirt=1
 assert.equal(combine(s,other,stack),'INCOMPATIBLE')
 other.dirt=0
 assert.equal(combine(s,other,stack),'')
 assert.equal(stack.count,5)
 assert.equal(pour(s,water,cup,200),'')
 assert.equal(mass(s,water),30)
 assert.equal(load(s,'me'),grams)
 assert.ok(verify(s)&&verify(JSON.parse(JSON.stringify(s))))
})
test('Общий вес, длина, объём, руки, содержимое и температура при переносе',()=>{
 const s=ledger('physical')
 const me=addRoot(s,'body','body','Я',{owner:'me'})
 const other=addRoot(s,'hands','hands','Руки',{owner:'you'})
 const floor=addRoot(s,'floor','ground','Пол')
 const pack=issue(s,me,'carry_02'),bat=issue(s,pack,'auto_01')
 const child=issue(s,pack,'carry_03'),bag=issue(s,floor,'carry_07')
 assert.equal(move(s,bag,child).code,'TOO_DEEP')
 const wood=issue(s,floor,'build_02')
 assert.equal(move(s,wood,pack).code,'TOO_LONG')
 const before=JSON.stringify(s)
 assert.equal(move(s,pack,other,1,{limit:9000}).code,'OVERLOAD')
 assert.equal(JSON.stringify(s),before)
 assert.equal(move(s,pack,other).code,'')
 assert.equal(load(s,'me'),0);assert.equal(load(s,'you'),15780)
 assert.equal(move(s,bat,other).code,'NEED_HANDS')
 const drink=issue(s,floor,'drink_02')
 assert.equal(move(s,drink,child).code,'TOO_LONG')
 const bottle=issue(s,floor,'drink_01'),cup=issue(s,floor,'kitchen_03')
 cup.fluid=fluid('drink_01',100,70,50)
 assert.equal(pour(s,bottle,cup,300),'NO_VOLUME')
 assert.equal(pour(s,bottle,cup,200),'')
 assert.equal(cup.fluid.quality,90);assert.equal(cup.fluid.tempC,30)
 assert.equal(pour(s,bottle,issue(s,floor,'garage_07'),5),'INCOMPATIBLE')
 const box=issue(s,floor,'clinic_05')
 assert.equal(move(s,bottle,box).code,'INCOMPATIBLE')
 const med=issue(s,floor,'clinic_12')
 assert.equal(move(s,med,box).code,'')
 box.sealed=true;touch(s,box)
 assert.equal(move(s,med,floor).code,'SEALED')
 assert.ok(verify(s))
 const clone=structuredClone(s)
 clone.roots.hands.contents.push(pack.id)
 assert.throws(()=>verify(clone))
 const more=structuredClone(s)
 more.items[child.id].contents.push(pack.id)
 assert.throws(()=>verify(more))
})
test('5000 перемещений и отказов, без переполнения, исчезновения массы и новых бутылок',()=>{
 const s=ledger('chaos')
 const rnd=stream(s.seed,'slots','one')
 const floor=addRoot(s,'floor','ground','Земля')
 const belt=addRoot(s,'belt','belt','Ремень',{owner:'me',capacityMl:2000,lengthMm:220})
 const targets=[floor,belt,...['carry_01','carry_02','carry_03','carry_05','carry_07'].map(d=>issue(s,floor,d))]
 for(const id of ['drink_01','drink_02','camp_06','med_01','ammo_01','melee_01'])issue(s,floor,id,id==='ammo_01'?35:1)
 const pick=<T>(arr:T[])=>arr[Math.floor(rnd()*arr.length)]
 const total=()=>mass(s,floor)+mass(s,belt)
 const origin=total()
 for(let n=0;n<5000;n++){
  const things=Object.values(s.items)
  const v=pick(things),b=pick(targets)
  const src=bin(s,v.parent)!.rev
  const before=s.rev
  const r=move(s,v,b,1+Math.floor(rnd()*v.count))
  if(r.code)assert.equal(before,s.rev)
  else assert.ok(s.rev>before&&src>=0)
  assert.equal(total(),origin)
  verify(s)
 }
})
