import assert from 'node:assert/strict'
import test from 'node:test'
import {attemptShot,jamChance} from '../combat/weapon-condition.ts'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {action,tick} from '../sim.ts'
import {idle,scene,ward} from './ward.ts'

function armed(){
 const env=ward(1),{w,p}=env
 Object.assign(p,{x:930,y:910})
 const gun=grant(w,'p','ranged_01')
 grant(w,'p','ammo_08');grant(w,'p','ammo_01',3)
 assert.equal(loadWeapon(w,'p'),'')
 return {...env,gun}
}

test('Оружие · формула задержки и состояние сохраняются на экземпляре',()=>{
 assert.equal(jamChance(100),0)
 assert.equal(jamChance(35),0)
 assert.ok(Math.abs(jamChance(10)-.0375)<1e-12)
 const {w,gun}=armed()
 gun.durability=10
 assert.equal(attemptShot(w,'p',()=>.038),'ok')
 assert.equal(attemptShot(w,'p',()=>.037),'jammed')
 assert.equal(gun.jammed,true)
 assert.ok(verify(w.store!))
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(next.store!.items[gun.id].jammed,true)
 assert.equal(next.players.p.clearJam,undefined)
})

test('Оружие · задержка не расходует патрон, работа прерывается и устраняется',t=>{
 const {w,p,gun,inputs}=armed()
 gun.durability=34
 t.mock.method(Math,'random',()=>0)
 action(w,'p','hit',{x:1,y:0})
 assert.equal(gun.jammed,true)
 assert.equal(p.ammo,3)
 assert.equal(w.events.some(e=>e.type==='shot'),false)
 assert.equal(w.events.at(-1)?.action,'load')
 p.cool=0
 action(w,'p','KeyR',{x:1,y:0})
 assert.equal(p.clearJam?.gun,gun.id)
 tick(w,new Map([['p',{...idle,x:1}]]))
 assert.equal(p.clearJam,undefined)
 assert.equal(gun.jammed,true)
 action(w,'p','KeyR',{x:1,y:0})
 p.hp--
 tick(w,inputs)
 assert.equal(p.clearJam,undefined)
 assert.equal(gun.jammed,true)
 action(w,'p','KeyR',{x:1,y:0})
 for(let i=0;i<29;i++)tick(w,inputs)
 assert.equal(gun.jammed,true)
 tick(w,inputs)
 assert.equal(gun.jammed,undefined)
 assert.notEqual(p.notice?.text,'Задержка оружия · R устранить')
 assert.equal(p.ammo,3)
 t.mock.restoreAll()
 t.mock.method(Math,'random',()=>1)
 action(w,'p','hit',{x:1,y:0})
 assert.equal(p.ammo,2)
 assert.ok(Math.abs(gun.durability-33.88)<1e-8)
 assert.ok(w.events.some(e=>e.type==='shot'))
})

test('Оружие · сломанный экземпляр не стреляет и не расходует патрон',()=>{
 const {w,p,gun}=armed()
 gun.durability=0
 action(w,'p','hit',{x:1,y:0})
 assert.equal(p.ammo,3)
 assert.equal(gun.jammed,undefined)
 assert.equal(w.events.some(e=>e.type==='shot'),false)
})
