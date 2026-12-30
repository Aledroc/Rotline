import assert from 'node:assert/strict'
import test from 'node:test'
import {repaired} from '../characters/work.ts'
import {grant,personal,wear} from '../inventory/actors.ts'
import {care} from '../inventory/care.ts'
import {compatible,issue,verify} from '../inventory/ledger.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {salvage,work} from '../inventory/service.ts'
import {restore} from '../persistence.ts'
import {action} from '../sim.ts'
import {scene,ward} from './ward.ts'

test('Обслуживание · тяжёлый ремонт снижает предел один раз за повреждение',()=>{
 const {w,s}=ward(1,'repair-episode'),tool=grant(w,'p','tools_02'),gun=grant(w,'p','ranged_01')
 gun.durability=10
 assert.equal(work(w,'p',tool,gun),'')
 assert.equal(gun.durability,18);assert.equal(gun.maxDurability,95);assert.equal(gun.severeRepair,true)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 const restored=saved.store!.items[gun.id],restoredTool=saved.store!.items[tool.id]
 for(let n=0;n<3;n++)assert.equal(work(saved,'p',restoredTool,restored),'')
 assert.equal(restored.durability,42);assert.equal(restored.maxDurability,95);assert.equal(restored.severeRepair,undefined)
 wear(saved.store!,restored,22)
 assert.equal(work(saved,'p',restoredTool,restored),'')
 assert.equal(restored.durability,28);assert.equal(restored.maxDurability,90);assert.equal(restored.severeRepair,true)
 assert.ok(verify(saved.store!));assert.ok(verify(s))
})

test('Обслуживание · небольшой ремонт и низкий предел не понижают текущее состояние',()=>{
 const {w,s}=ward(1),tool=grant(w,'p','tools_02'),gun=grant(w,'p','ranged_01')
 gun.durability=60
 assert.equal(work(w,'p',tool,gun),'');assert.equal(gun.durability,68);assert.equal(gun.maxDurability,undefined)
 gun.maxDurability=30;gun.durability=29
 assert.equal(work(w,'p',tool,gun),'');assert.equal(gun.durability,30);assert.equal(gun.maxDurability,30)
 wear(s,gun,6)
 assert.equal(work(w,'p',tool,gun),'');assert.equal(gun.durability,25);assert.equal(gun.maxDurability,25)
 const wearBefore=tool.durability
 assert.equal(work(w,'p',tool,gun),'Выберите изношенный предмет')
 assert.equal(tool.durability,wearBefore)
 assert.ok(verify(s))
})

test('Обслуживание · выстрел загрязняет, набор очищает без снятия задержки',()=>{
 const {w,p,s}=ward(1),gun=grant(w,'p','ranged_01'),kit=grant(w,'p','utility_09')
 grant(w,'p','ammo_08');grant(w,'p','ammo_01',1);assert.equal(loadWeapon(w,'p'),'')
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
 assert.equal(p.ammo,0);assert.ok(Math.abs(gun.durability-99.88)<1e-8);assert.ok(Math.abs(gun.dirt-.1)<1e-8)
 gun.jammed=true
 const old=kit.durability
 assert.equal(care(w,'p',kit,gun),'');assert.equal(gun.dirt,0);assert.equal(gun.jammed,true)
 assert.equal(kit.durability,old-3)
 assert.equal(care(w,'p',kit,gun),'NO_NEED');assert.equal(kit.durability,old-3)
 assert.ok(verify(s))
})

test('Обслуживание · разные пределы не объединяются, повреждённое состояние отвергается',()=>{
 const {w,s}=ward(1),root=personal(s,'p','overflow')
 const a=issue(s,root,'ammo_06'),b=issue(s,root,'ammo_06')
 a.durability=b.durability=90;b.maxDurability=95
 assert.equal(compatible(a,b),false)
 b.maxDurability=100;assert.equal(compatible(a,b),true)
 b.severeRepair=true;assert.equal(compatible(a,b),false)
 b.severeRepair=false;b.maxDurability=85
 assert.throws(()=>verify(s),/Предел прочности/)
 b.maxDurability=95;assert.ok(verify(s));assert.ok(w.store)
})


test('Обслуживание · задержка не загрязняет оружие и не расходует патрон',t=>{
 const {w,p,s}=ward(1),gun=grant(w,'p','ranged_01')
 grant(w,'p','ammo_08');grant(w,'p','ammo_01',1);assert.equal(loadWeapon(w,'p'),'')
 gun.durability=34;t.mock.method(Math,'random',()=>0)
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
 assert.equal(gun.jammed,true);assert.equal(gun.dirt,0);assert.equal(p.ammo,1);assert.ok(verify(s))
})

test('Обслуживание · бонус специалиста не превышает предел детали',()=>{
 const {w,p,s}=ward(1),part=grant(w,'p','auto_01')
 p.skills.mechanics.level=8;p.skills.mechanics.perks=[0,0,0,0]
 part.durability=92;part.maxDurability=95
 repaired(w,'p',part,80)
 assert.equal(part.durability,95);assert.ok(verify(s))
})


test('Обслуживание · сломанное разряженное оружие можно разобрать',()=>{
 const {w,s}=ward(1),gun=grant(w,'p','ranged_01')
 gun.durability=0
 assert.equal(salvage(w,'p',gun),'')
 assert.equal(s.items[gun.id],undefined)
 assert.ok(Object.values(s.items).some(v=>v.definitionId==='salvage_11'||v.definitionId==='salvage_12'))
 assert.ok(verify(s))
})

test('Обслуживание · ремонт не ухудшает состояние на границах разных пределов',()=>{
 const {w,s}=ward(1),tool=grant(w,'p','tools_02'),gun=grant(w,'p','ranged_01')
 for(const ceiling of [5,10,25,30,35,40,95,100])for(const before of [0,ceiling-1,Math.min(ceiling-1,34)]){
  gun.maxDurability=ceiling;gun.durability=before;delete gun.severeRepair
  assert.equal(work(w,'p',tool,gun),'')
  assert.ok(gun.durability>=before&&gun.durability<=gun.maxDurability!,`${before} / ${ceiling}`)
  assert.ok(gun.maxDurability!>=5&&gun.maxDurability!<=ceiling)
  assert.ok(verify(s))
 }
})
