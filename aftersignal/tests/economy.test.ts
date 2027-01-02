import test from 'node:test'
import assert from 'node:assert/strict'
import {profiles,chance,draw,matchingAmmo,usableTable,type Profile} from '../inventory/profiles.ts'
import {catalog,definition,tickHour} from '../inventory/catalog.ts'
import {children,inside,verify,issue,addRoot,mass} from '../inventory/ledger.ts'
import {grant,carrying,personal} from '../inventory/actors.ts'
import {initialize} from '../inventory/state.ts'
import {ageStock,freshness,setLid} from '../inventory/climate.ts'
import {stream} from '../worldgen/spatial.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize,searchable} from '../interiors/supplies.ts'
import {district,spawnHero,action,tick,give,answer,fresh,hero} from '../sim.ts'
import {restore} from '../persistence.ts'

const scene=buildScene('training')
function play(){
 const w=district('training',scene)
 w.mobs=[]
 const p=w.players.p=spawnHero(w,'mechanic')
 const q=w.players.q=spawnHero(w,'medic',1)
 const s=initialize(w)
 return {w,p,q,s}
}

test('LOOT-01 · 100 000 полных участков по расширенной таблице 06, все десять профилей и шесть попыток',()=>{
 let count=0,weapons=0
 const coverage=new Set<string>()
 for(const [id,p] of Object.entries(profiles)){
  assert.ok(usableTable(p),id)
  for(const c of p.choices)for(const d of c.ids)coverage.add(d)
 }
 assert.deepEqual([...catalog.keys()].filter(k=>!coverage.has(k)).sort(),['camp_16','pocket_02'])
 for(const profile of Object.keys(profiles).slice(0,10) as Profile[]){
  const p=profiles[profile]
  let full=0,slots=0
  for(let i=0;i<10000;i++){
   const rows=draw('visits',i+'',profile)
   if(rows.length){
    full++;slots+=rows.length
    assert.ok(rows.length>=p.min&&rows.length<=p.max)
   }
  }
  assert.ok(Math.abs(full/10000-p.nonEmpty)<.021,profile)
  assert.ok(Math.abs(slots/full-(p.min+p.max)/2)<.065,profile)
 }
 for(let i=0;i<100000;i++){
  const id='station/'+i
  if(stream('area','security',id)()>=.7)continue
  count++
  const contents=draw('secret',id,'secure_locker')
  const guns=contents.filter(v=>v?.id.startsWith('ranged_'))
  assert.ok(guns.length<=1)
  if(guns.length){
   weapons++
   const compatible=matchingAmmo[definition(guns[0]!.id).number-1]
   for(const v of contents)if(v?.id.startsWith('ammo_'))assert.equal(v.id,compatible)
  }
  assert.ok(!draw('secret',id,'secure_locker',{training:true}).some(v=>v?.id==='ranged_01'))
 }
 console.log('Полная таблица · секций',count,'находок',weapons)
 assert.ok(Math.abs(weapons-29120)<=600)
 const blocked=draw('area','empty','sterile',{maxMass:1})
 assert.deepEqual(blocked,[null])
 assert.equal(chance(profiles.luggage,{history:'evacuation',portable:true}),.375)
 assert.equal(chance(profiles.luggage,{history:'looted'}),.75*.3)
 assert.equal(chance(profiles.luggage,{history:'looted',closed:true}),.75*.8)
})
test('Каждый склад обучения · наполнение один раз, точная ссылка на модель, без второго груза и оружия',()=>{
 const {w,s}=play()
 let opened=0
 for(const plan of scene.map.plans){
  const f=floorOf(scene,plan)
  if(!f)continue
  for(const v of f.fixtures.filter(searchable)){
   if(v.key)w.geo!.changes[v.id]={unlocked:true}
   const root=materialize(w,f,v)
   const original=JSON.stringify(s.searched[v.id])
   const repeat=materialize(w,f,v)
   assert.equal(original,JSON.stringify(s.searched[v.id]))
   assert.equal(root[0],repeat[0])
   opened++
  }
 }
 assert.ok(opened>50)
 assert.ok(verify(s))
 for(const id of ['ranged_01','clinic_05','clinic_06','clinic_12','power_05','pocket_02']){
  assert.equal(Object.values(s.items).filter(v=>v.definitionId===id).length,1,id)
 }
 assert.equal(s.items[s.equipment.auto_01].charge,3)
 assert.equal(s.van.fuel,6000)
 assert.equal(inside(s,s.roots['site/2']).find(v=>v.definitionId==='auto_01')!.charge,90)
 assert.equal(inside(s,s.roots['site/0']).find(v=>v.definitionId==='pocket_02')!.keyOwner,'van')
 assert.equal(inside(s,s.roots['site/3']).find(v=>v.definitionId==='signal_02')!.charge,0)
 const box=children(s,s.roots['site/4/case'])[0]
 assert.equal(mass(s,box),2950)
 assert.ok(box.sealed)
 assert.equal(children(s,box).length,2)
 const cart=w.drops.find(v=>v.cart)!
 assert.ok(cart.x<1072&&Math.abs(cart.y-996)<.01)
 const after=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 assert.deepEqual(after.store!.items,s.items)
 assert.deepEqual(after.store!.searched,s.searched)
 console.log('Обыски',opened,'секций',Object.keys(s.roots).length)
})
test('Порча · нагрев до осмотра, запах, холод, открытая дверь, жара, заморозка',()=>{
 const w=fresh()
 const s=initialize(w)
 function time(d:string,h:number,temp:number,cold=0){
  const r=addRoot(s,'cold'+s.serial,'fridge','Отсек',{cold})
  const v=issue(s,r,d)
  ageStock(w,r,h*tickHour,temp)
  return v
 }
 assert.equal(freshness(time('fresh_13',9,20)),'warning')
 assert.equal(freshness(time('fresh_13',12,20)),'spoiled')
 assert.equal(freshness(time('fresh_12',10,33)),'spoiled')
 assert.equal(freshness(time('drink_06',25,20)),'spoiled')
 assert.equal(freshness(time('fresh_04',96,20)),'spoiled')
 assert.equal(time('fresh_13',20,-8).warm,1800)
 assert.equal(time('fresh_13',12,20,6000).warm,31200)
 const fridge=addRoot(s,'cold','fridge','Лоток',{cold:6000})
 setLid(w,fridge,true);assert.equal(fridge.cold,5500)
 ageStock(w,fridge,1500);assert.equal(fridge.cold,1000)
 assert.equal(freshness(time('fresh_13',24,5)),'fresh')
})
test('Миграция 10 → 11 · один и тот же заряженный магазин, ключ смены, перегруз прежнего мира и повтор',()=>{
 const w=fresh()
 w.version=10
 const p=w.players.p=hero('mechanic')
 Object.assign(p,{ammo:10,chamber:true,inserted:true,accessKeys:['shift/only']})
 Object.assign(p.bag,{auto_01:5,pocket_03:1,ranged_01:1,ammo_01:7})
 w.sites[3].empty=true
 w.dead.push({x:901,y:902,bag:{med_01:20}})
 const old=JSON.stringify(w)
 const next=restore(w,'')
 const s=next.store!
 assert.equal(JSON.stringify(w),old)
 assert.equal(next.players.p.bag.auto_01,5)
 assert.equal(carrying(s,'p','pocket_03')!.keyOwner,'shift/only')
 assert.equal(children(s,s.roots['site/3']).length,0)
 assert.ok(personal(s,'p','overflow').contents.length)
 assert.deepEqual(children(s,personal(s,'p','loaded')).map(v=>v.count),[1,10])
 const roundtrip=restore(JSON.parse(JSON.stringify(next)),'')
 assert.deepEqual(roundtrip.store,s)
 const broken=structuredClone(roundtrip)
 broken.store!.items[carrying(s,'p','auto_01')!.id].definitionId='bad_ref'
 assert.throws(()=>restore(broken,''))
})
test('Содержимое переданной сумки, выбитый магазин, обрыв и смерть сохраняют идентичность',()=>{
 const {w,s,p,q}=play()
 Object.assign(q,{x:p.x,y:p.y})
 const pouch=grant(w,'p','carry_03')
 const note=issue(s,pouch,'paper_06')
 give(w,'p','carry_03')
 assert.ok(answer(w,'q',w.offers[0].serial,true))
 assert.equal(carrying(s,'q','paper_06')!.id,note.id)
 assert.equal(carrying(s,'p','paper_06'),undefined)
 assert.equal(note.parent,pouch.id)
 const pistol=grant(w,'p','ranged_01'),mag=grant(w,'p','ammo_08'),ammo=grant(w,'p','ammo_01',12)
 const idle=new Map([['p',{x:0,y:0,run:false,slow:false}]])
 action(w,'p','KeyR',p)
 for(let i=0;i<22;i++)tick(w,idle)
 const next=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 assert.equal(next.store!.items[mag.id].parent,personal(s,'p','loaded').id)
 assert.equal(next.store!.items[ammo.id].count,12)
 p.hp=0;tick(w,idle)
 const body=s.roots[w.dead[0].root!]
 assert.ok(inside(s,body).includes(mag)&&inside(s,body).includes(ammo)&&inside(s,body).includes(pistol))
 assert.equal(Object.values(s.items).filter(v=>v.definitionId==='ammo_08'&&v.id===mag.id).length,1)
 assert.equal(carrying(s,'p','ranged_01'),undefined)
 assert.ok(verify(s))
})
