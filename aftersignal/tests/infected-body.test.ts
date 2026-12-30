import assert from 'node:assert/strict'
import test from 'node:test'
import {aimParts} from '../infected/aim.ts'
import {hitBody,isHitZone} from '../infected/body.ts'
import {beginGrasp,type Grasp} from '../infected/grapple.ts'
import {action,spawnHero,tick,type Mob} from '../sim.ts'
import {restore} from '../persistence.ts'
import {scene,ward} from './ward.ts'

test('Конечности · самостоятельное структурное повреждение, множители и рука захвата',()=>{
 const {w,p}=ward(1)
 Object.assign(p,{x:930,y:910})
 const z:Mob={x:929.25,y:910,hp:100,cool:0,form:'ordinary'}
 w.mobs=[z]
 assert.ok(beginGrasp(w,z,'p'))
 assert.equal(z.grasp?.arm,0)
 hitBody(w,z,44,'leftArm')
 assert.equal(z.arms![0],44)
 assert.ok(z.grasp)
 hitBody(w,z,1,'leftArm')
 assert.equal(z.arms![0],45)
 assert.equal(z.grasp,undefined)
 assert.ok(Math.abs(z.hp-(100-45*.45))<1e-8)
 assert.ok(beginGrasp(w,z,'p'))
 assert.equal((z.grasp as Grasp|undefined)?.arm,1)
 hitBody(w,z,45,'rightArm')
 assert.equal(z.grasp,undefined)
 assert.equal(beginGrasp(w,z,'p'),false)
 assert.deepEqual(z.arms,[45,45])
})

test('Опорная нога · падение 0,7 с, сохранение и ползание того же тела',()=>{
 const {w,inputs}=ward(0)
 const z:Mob={x:930,y:910,hp:100,cool:0,form:'ordinary',strike:{start:0,target:'absent',x:1,y:0,hit:false}}
 w.mobs=[z]
 hitBody(w,z,45,'leftLeg')
 assert.equal(z.legs![0],45)
 assert.ok(Math.abs(z.hp-(100-45*.55))<1e-8)
 assert.equal(z.fallUntil,14)
 assert.equal(z.strike,undefined)
 for(let i=0;i<7;i++)tick(w,inputs)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(next.mobs[0].fallUntil,14)
 for(let i=0;i<6;i++)tick(next,inputs)
 assert.equal(next.mobs[0].form,'ordinary')
 tick(next,inputs)
 assert.equal(next.mobs[0].form,'crawling')
 assert.equal(next.mobs[0].fallUntil,undefined)
 assert.equal(next.mobs[0].legs![0],45)
 const again=restore(JSON.parse(JSON.stringify(next)),'training',scene)
 assert.equal(again.mobs[0].form,'crawling')
 assert.equal(again.mobs[0].legs![0],45)
 const survivor=spawnHero(again,'mechanic')
 assert.equal('form' in survivor,false)
 assert.equal('fallUntil' in survivor,false)
})

test('Удар игрока · выбор руки, старый прицел и геометрия мишени',()=>{
 const {w,p}=ward(1)
 Object.assign(p,{x:930,y:910})
 const z:Mob={x:929.25,y:910,hp:100,cool:0,form:'ordinary'}
 w.mobs=[z]
 action(w,'p','hit',{x:-1,y:0},false,'leftArm')
 assert.ok(Math.abs(z.hp-(100-34*.45))<1e-8)
 assert.equal(z.arms![0],34)
 p.cool=0
 action(w,'p','hit',{x:-1,y:0},false,'leftArm')
 assert.equal(z.arms![0],45)
 assert.ok(isHitZone('rightLeg'))
 assert.equal(isHitZone('__proto__'),false)
 const upright=aimParts(z,w.t),falling=aimParts({...z,fallUntil:w.t+7},w.t),crawling=aimParts({...z,form:'crawling'},w.t)
 assert.equal(upright.length,6)
 assert.ok(Math.abs(falling[0].y)<Math.abs(upright[0].y))
 assert.equal(crawling[0].y,upright[0].y*.5)
})
