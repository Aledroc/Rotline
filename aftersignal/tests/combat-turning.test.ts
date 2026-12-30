import assert from 'node:assert/strict'
import test from 'node:test'
import {turnToward,weaponTurnStep} from '../combat/turning.ts'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {action,district,spawnHero,tick,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {syntheticPiece} from './glass-fixture.ts'

const idle={x:0,y:0,run:false,slow:false}
test('Ствол · кратчайшая дуга и ограничение поворота на 180°',()=>{
 let yaw=0
 for(let n=0;n<9;n++){
  const next=turnToward(yaw,Math.PI,weaponTurnStep)
  assert.ok(Math.abs(next-yaw)<=weaponTurnStep+1e-10)
  yaw=next
 }
 assert.ok(Math.abs(yaw-Math.PI)>1e-6)
 assert.ok(Math.abs(turnToward(yaw,Math.PI,weaponTurnStep)-Math.PI)<1e-10)
 const across=turnToward(Math.PI-.05,-Math.PI+.05,weaponTurnStep)
 assert.ok(Math.abs(across-(-Math.PI+.05))<1e-10)
})

test('Ствол · сервер поворачивает по тикам и использует фактическое направление',()=>{
 const map=buildScene('training'),w=district('training',map),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:930,y:910,aiming:true,weaponYaw:-Math.PI/2,aimYaw:0})
 initialize(w,'turning-test');grant(w,'p','ranged_01');grant(w,'p','ammo_08');grant(w,'p','ammo_01',2)
 assert.equal(loadWeapon(w,'p'),'')
 const wall=syntheticPiece('test/muzzle-north','wall',0,0,1)
 Object.assign(wall,{a:{x:929,y:909.3},b:{x:931,y:909.3},bounds:{left:929,right:931,bottom:909.3,top:909.3}})
 map.walls.add(wall)
 const z:Mob={x:932,y:910,hp:100,cool:0,stagger:1000};w.mobs=[z]
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
 assert.equal(p.ammo,2);assert.equal(z.hp,100);assert.equal(w.events.length,0)
 const inputs=new Map([['p',idle]])
 tick(w,inputs)
 assert.ok(Math.abs(p.weaponYaw-(-Math.PI/2+weaponTurnStep))<1e-10)
 assert.equal(p.motion.yaw,p.weaponYaw)
 for(let n=1;n<5;n++)tick(w,inputs)
 assert.ok(Math.abs(p.weaponYaw)<1e-10)
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
 assert.equal(p.ammo,1);assert.equal(z.hp,77)
})
