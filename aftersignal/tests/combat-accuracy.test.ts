import assert from 'node:assert/strict'
import test from 'node:test'
import {accuracy,recoilAfterShot,recoverRecoil} from '../combat/accuracy.ts'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {action,type Mob} from '../sim.ts'
import {ward} from './ward.ts'

test('Точность · поза, движение, паника, навык, отдача и минимальный угол',()=>{
 const {p}=ward(1)
 p.skills.shooting.level=0;p.panic=0;p.recoil=0;p.motion.pace=0;p.aiming=true
 assert.equal(accuracy(p,1.6),1.6)
 p.motion.crouch=1;assert.equal(accuracy(p,1.6),1.6*.76)
 p.motion.pace=1;p.panic=75;p.skills.shooting.level=5;p.recoil=.4
 assert.ok(Math.abs(accuracy(p,1.6)-(1.6*.76*1.6*1.5*.8+.4))<1e-10)
 p.aiming=false
 assert.ok(Math.abs(accuracy(p,1.6)-(1.6*2.2*1.6*1.5*.8+.4))<1e-10)
 p.motion.pace=0;p.panic=0;p.recoil=0;p.aiming=true;p.skills.shooting.level=10
 assert.equal(accuracy(p,.01),.15)
 assert.equal(recoilAfterShot(0,5),2)
 assert.equal(recoverRecoil(.025),0)
 assert.equal(recoilAfterShot(8,5),8)
})

test('Точность · серверный выбор луча может попасть или промахнуться',()=>{
 const {w,p}=ward(1)
 Object.assign(p,{x:930,y:910});p.aiming=false;p.skills.shooting.level=0
 grant(w,'p','ranged_01');grant(w,'p','ammo_08');grant(w,'p','ammo_01',2)
 assert.equal(loadWeapon(w,'p'),'')
 const z:Mob={x:938,y:910,hp:100,cool:0};w.mobs=[z]
 let n=0
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>[1,0][n++%2])
 assert.equal(z.hp,100);assert.equal(p.ammo,1);assert.ok(p.recoil>0)
 p.cool=0
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
 assert.equal(z.hp,77);assert.equal(p.ammo,0)
})
