import assert from 'node:assert/strict'
import test from 'node:test'
import {pelletDirections} from '../combat/pellets.ts'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {action,type Mob} from '../sim.ts'
import {paneFixture} from './glass-fixture.ts'
import {scene,ward} from './ward.ts'

function shotgun(model:'ranged_03'|'ranged_04'){
 const env=ward(1,'pellets-'+model),{w,p}=env
 const gun=grant(w,'p',model);p.gunId=gun.id
 grant(w,'p','ammo_04',2)
 assert.equal(loadWeapon(w,'p'),'');assert.equal(loadWeapon(w,'p'),'')
 return env
}
function fixedRandom(fn:()=>void,value=.5){
 const before=Math.random
 try{Math.random=()=>value;fn()}finally{Math.random=before}
}
test('Дробь · треугольное распределение ограничено полууглом',()=>{
 let i=0
 const values=[1,0,0,1,.5,.5]
 const rays=pelletDirections({x:1,y:0},5,3,()=>values[i++])
 assert.ok(Math.abs(Math.atan2(rays[0].y,rays[0].x)*180/Math.PI-5)<1e-10)
 assert.ok(Math.abs(Math.atan2(rays[1].y,rays[1].x)*180/Math.PI+5)<1e-10)
 assert.equal(rays[2].y,0)
 assert.deepEqual(pelletDirections({x:0,y:0},5,10),[])
})
for(const [model,damage] of [['ranged_03',80],['ranged_04',70]] as const)test('Дробь · один патрон и десять попаданий '+model,()=>{
 const {w,p}=shotgun(model)
 Object.assign(p,{x:930,y:910})
 const z:Mob={x:932,y:910,hp:200,cool:0,stagger:1000};w.mobs=[z]
 fixedRandom(()=>action(w,'p','hit',{x:1,y:0}))
 assert.equal(z.hp,200-damage)
 assert.equal(p.ammo,1)
 assert.equal(w.events.filter(e=>e.type==='shot').length,1)
})
test('Дробь · союзник останавливает все дробины',()=>{
 const {w,p}=shotgun('ranged_03')
 Object.assign(p,{x:930,y:910})
 const ally=w.players.q={...p,x:931,y:910,online:true}
 const z:Mob={x:932,y:910,hp:100,cool:0};w.mobs=[z]
 fixedRandom(()=>action(w,'p','hit',{x:1,y:0}))
 assert.equal(z.hp,100);assert.equal(ally.hp,100);assert.equal(p.ammo,1)
})
test('Дробь · первое попадание разбивает стекло, остальные проходят через разбитое',()=>{
 const {w,p}=shotgun('ranged_03'),f=paneFixture(w,scene,'window')
 Object.assign(p,f.from)
 const z:Mob={...f.to,hp:200,cool:0,stagger:1000};w.mobs=[z]
 fixedRandom(()=>action(w,'p','hit',{x:z.x-p.x,y:z.y-p.y}))
 assert.equal(z.hp,122)
 assert.equal(w.geo!.changes[f.piece.id].broken,true)
 assert.equal(w.events.filter(e=>e.type==='glass').length,1)
})

test('Дробь · отдельные лучи попадают в разные цели и объединяют урон',()=>{
 const {w,p}=shotgun('ranged_03')
 Object.assign(p,{x:930,y:910})
 const a:Mob={x:933,y:910.2625,hp:100,cool:0},b:Mob={x:933,y:909.7375,hp:100,cool:0}
 w.mobs=[a,b]
 const before=Math.random
 let n=0
 try{
  Math.random=()=>n++===0?.5:[1,0,0,1][(n-2)%4]
  action(w,'p','hit',{x:1,y:0})
 }finally{Math.random=before}
 assert.equal(a.hp,60);assert.equal(b.hp,60)
 assert.equal(p.ammo,1)
})
