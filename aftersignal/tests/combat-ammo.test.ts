import assert from 'node:assert/strict'
import test from 'node:test'
import {grant,personal,refresh} from '../inventory/actors.ts'
import {beginInventory,byCommand,ref} from '../inventory/commands.ts'
import {bin,children,move,verify} from '../inventory/ledger.ts'
import {guns,loadWeapon} from '../inventory/loadout.ts'
import {commonFrame} from '../inventory/public.ts'
import type {Request,Thing} from '../inventory/model.ts'
import {restore} from '../persistence.ts'
import {action,tick,type Mob} from '../sim.ts'
import {scene,ward} from './ward.ts'

function itemCommand(env:ReturnType<typeof ward>,gun:Thing,commandId:string,option?:string){
 const {w,s,run}=env
 const c:Request={type:'UseItem',commandId,v:1,inputSeq:1,from:ref(bin(s,gun.parent)!),itemId:gun.id,option}
 const immediate=beginInventory(w,'p',c)
 if(immediate)return immediate
 for(let i=0;i<100&&w.players.p.packing;i++)run(1)
 const receipt=byCommand(s,'p',commandId)
 assert.ok(receipt)
 return receipt
}

test('Оружие · предел заряда всех десяти моделей',()=>{
 for(const [index,spec] of guns.entries()){
  const {w,p,s}=ward(1,'capacity-'+index)
  const gun=grant(w,'p','ranged_'+String(index+1).padStart(2,'0'))
  p.gunId=gun.id
  if(spec.mag)grant(w,'p',spec.mag)
  grant(w,'p',spec.round,spec.capacity+3)
  if([1,2,3,5].includes(index))for(let n=0;n<spec.capacity-1;n++){
   assert.equal(loadWeapon(w,'p'),'',gun.definitionId)
   assert.equal(p.ammo,n+1,gun.definitionId)
  }
  assert.equal(loadWeapon(w,'p'),'',gun.definitionId)
  assert.equal(p.ammo,spec.capacity,gun.definitionId)
  const detachable=!!spec.mag&&spec.mag!=='ammo_11'
  assert.equal(loadWeapon(w,'p'),detachable?'':'Оружие заряжено',gun.definitionId)
  assert.equal(p.ammo,spec.capacity+Number(detachable),gun.definitionId)
  assert.ok(verify(s))
  const visible=JSON.parse(commonFrame(w)+'}').players.p
  assert.equal(visible.weaponDef,gun.definitionId)
  assert.equal(visible.weaponAmmo,spec.round)
  assert.equal('gunId' in visible,false)
  const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
  assert.equal(next.players.p.ammo,p.ammo,gun.definitionId)
  assert.equal(next.players.p.chamber,true,gun.definitionId)
 }
})

test('Оружие · полный магазин не сообщает об отсутствии патронов',()=>{
 const {w,p}=ward(1)
 const gun=grant(w,'p','ranged_01')
 grant(w,'p','ammo_08');grant(w,'p','ammo_01',13)
 assert.equal(loadWeapon(w,'p'),'')
 assert.equal(loadWeapon(w,'p'),'')
 assert.equal(p.ammo,13)
 assert.equal(p.bag.ammo_01??0,0)
 assert.equal(p.gunId,gun.id)
 action(w,'p','KeyR',{x:1,y:0})
 assert.equal(p.notice?.text,'Оружие заряжено')
})

test('Оружие · чужие боеприпасы и отказ переноса не изменяют заряд',()=>{
 const {w,p,s}=ward(2)
 const gun=grant(w,'p','ranged_01'),mag=grant(w,'p','ammo_08')
 const rounds=grant(w,'p','ammo_01',2),foreign=grant(w,'q','ammo_01',1)
 p.gunId=gun.id
 assert.equal(loadWeapon(w,'p',foreign),'NO_ACCESS')
 assert.equal(p.ammo,0)
 const origin=mag.parent,loaded=personal(s,'p','loaded')
 loaded.capacityMl=150
 assert.equal(loadWeapon(w,'p'),'NO_VOLUME')
 assert.equal(mag.parent,origin)
 assert.equal(rounds.count,2)
 assert.equal(p.inserted,false)
 assert.equal(p.ammo,0)
 assert.equal(children(s,loaded).length,0)
 assert.ok(verify(s))
})

test('Оружие · досылание имеющегося заряда не требует новых боеприпасов',()=>{
 for(const [index,spec] of guns.entries()){
  if(index===0)continue
  const {w,p,run}=ward(1,'chamber-'+index)
  const gun=grant(w,'p','ranged_'+String(index+1).padStart(2,'0'))
  p.gunId=gun.id
  if(spec.mag&&spec.mag!=='ammo_11')grant(w,'p',spec.mag)
  grant(w,'p',spec.round,1)
  assert.equal(loadWeapon(w,'p'),'')
  p.chamber=false
  assert.equal(p.bag[spec.round]??0,0)
  action(w,'p','KeyR',{x:1,y:0})
  if([4,6,7].includes(index)){assert.equal(p.chamber,false,gun.definitionId);run(14)}
  assert.equal(p.chamber,true,gun.definitionId)
  assert.equal(p.ammo,1,gun.definitionId)
 }
})

test('Оружие · заряженный экземпляр можно взять в руки и разрядить после поломки',()=>{
 const env=ward(1),{w,p,s}=env
 const gun=grant(w,'p','ranged_01')
 grant(w,'p','ammo_08');grant(w,'p','ammo_01',1)
 assert.equal(loadWeapon(w,'p'),'')
 assert.equal(itemCommand(env,gun,'take-loaded').code,'OK')
 assert.equal(gun.parent,personal(s,'p','hands').id)
 assert.equal(p.ammo,1)
 gun.durability=0
 assert.equal(itemCommand(env,gun,'empty-broken','empty').code,'OK')
 assert.equal(p.ammo,0)
 assert.equal(p.chamber,false)
 assert.ok(verify(s))
})

test('Оружие · пустой патронник не наносит удар и сообщает о зарядке',()=>{
 const env=ward(1),{w,p,s}=env
 Object.assign(p,{x:930,y:910})
 const gun=grant(w,'p','ranged_01')
 assert.equal(itemCommand(env,gun,'take-empty').code,'OK')
 const z:Mob={x:930.8,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 action(w,'p','hit',{x:1,y:0})
 assert.equal(z.hp,100)
 assert.equal(p.notice?.text,'Пустой патронник · R зарядить')
 assert.equal(w.events.at(-1)?.type,'use')
 assert.equal(p.ammo,0)
 p.cool=0
 action(w,'p','KeyR',{x:1,y:0})
 assert.equal(p.notice?.text,'Нет подходящих боеприпасов')
 grant(w,'p','ammo_01',2);grant(w,'p','ammo_09')
 action(w,'p','KeyR',{x:1,y:0})
 assert.match(p.notice!.text,/Несовместимый магазин/)
 grant(w,'p','ammo_08')
 action(w,'p','KeyR',{x:1,y:0})
 assert.equal(p.notice,undefined)
 for(let i=0;i<41;i++)tick(w,env.inputs)
 assert.equal(p.ammo,2)
 assert.equal(p.chamber,true)
 assert.equal(p.reloading,false)
 assert.ok(verify(s))
 refresh(w,'p')
})

test('Оружие · пустой пистолет в другой руке не становится кулачной атакой',()=>{
 const env=ward(1),{w,p,s}=env
 Object.assign(p,{x:930,y:910})
 const light=grant(w,'p','power_13'),gun=grant(w,'p','ranged_01')
 assert.equal(move(s,light,personal(s,'p','hands')).code,'')
 refresh(w,'p')
 assert.equal(itemCommand(env,gun,'second-hand').code,'OK')
 assert.equal(p.carry.held,'power_13')
 const z:Mob={x:930.8,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 action(w,'p','hit',{x:1,y:0})
 assert.equal(z.hp,100)
 assert.equal(p.notice?.text,'Пустой патронник · R зарядить')
})

test('Оружие · пистолет, вручную перенесённый во вторую руку, выбирается для зарядки',()=>{
 const {w,p,s,run}=ward(1)
 const light=grant(w,'p','power_13'),gun=grant(w,'p','ranged_02')
 assert.equal(move(s,light,personal(s,'p','hands')).code,'')
 assert.equal(move(s,gun,personal(s,'p','hands')).code,'')
 refresh(w,'p')
 assert.equal(p.gunId,gun.id)
 const visible=JSON.parse(commonFrame(w)+'}').players.p
 assert.equal(visible.weaponDef,'ranged_02')
 assert.equal(visible.weaponAmmo,'ammo_02')
 grant(w,'p','ammo_02',1)
 action(w,'p','KeyR',{x:1,y:0})
 assert.equal(p.ammo,0);run(10)
 assert.equal(p.ammo,1)
 assert.equal(p.chamber,true)
})

test('Оружие · пистолет в сумке не стреляет вместо другого оружия в руках',()=>{
 const {w,p,s}=ward(1)
 Object.assign(p,{x:930,y:910})
 const packed=grant(w,'p','ranged_01')
 grant(w,'p','ammo_08');grant(w,'p','ammo_01',1)
 assert.equal(loadWeapon(w,'p'),'')
 const held=grant(w,'p','ranged_02')
 assert.equal(move(s,held,personal(s,'p','hands')).code,'')
 refresh(w,'p')
 assert.equal(p.gunId,packed.id)
 const z:Mob={x:931,y:910,hp:100,cool:0,stagger:1000}
 w.mobs=[z]
 action(w,'p','hit',{x:1,y:0})
 assert.equal(z.hp,100)
 assert.equal(p.ammo,1)
 assert.match(p.notice!.text,/Другое оружие/)
 p.cool=0
 action(w,'p','KeyR',{x:1,y:0})
 assert.match(p.notice!.text,/Другое оружие/)
 assert.equal(p.ammo,1)
})
