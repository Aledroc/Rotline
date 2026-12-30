import assert from 'node:assert/strict'
import test from 'node:test'
import {firstShotTarget,rayEntry} from '../combat/raycast.ts'
import {action as gameAction,fresh,hero,type Mob} from '../sim.ts'

// The geometric tests exercise the centre ray, independent of random spread.
const action=(w:Parameters<typeof gameAction>[0],id:string,key:string,aim:Parameters<typeof gameAction>[3],head=false,zone?:Parameters<typeof gameAction>[5])=>gameAction(w,id,key,aim,head,zone,()=>.5)

test('Луч · первое пересечение силуэта, направление и граница',()=>{
 const o={x:0,y:0},d={x:2,y:0}
 assert.equal(rayEntry(o,d,{x:2,y:0},.5),1.5)
 assert.equal(rayEntry(o,d,{x:2,y:.5},.5),2)
 assert.equal(rayEntry(o,d,{x:2,y:.51},.5),undefined)
 assert.equal(rayEntry(o,d,{x:-2,y:0},.5),undefined)
 assert.equal(rayEntry(o,{x:0,y:0},{x:2,y:0},.5),undefined)
})

test('Выстрел · первый силуэт важнее расстояния до центра, союзник блокирует',()=>{
 const w=fresh(),p=w.players.p=hero('mechanic')
 Object.assign(p,{x:930,y:910,ammo:2,chamber:true})
 const near:Mob={x:935,y:910.35,hp:100,cool:0}
 const first:Mob={x:935.1,y:910,hp:100,cool:0}
 w.mobs=[near,first]
 assert.equal(firstShotTarget(w,'p',{x:1,y:0},42,false),first)
 action(w,'p','hit',{x:1,y:0})
 assert.equal(near.hp,100)
 assert.equal(first.hp,77)
 const ally=w.players.ally=hero('medic')
 Object.assign(ally,{x:935.05,y:910})
 p.cool=0
 action(w,'p','hit',{x:1,y:0})
 assert.equal(first.hp,77)
 assert.equal(ally.hp,100)
 assert.equal(p.ammo,0)
})

test('Выстрел · этаж, ярус, живые участники и дальность',()=>{
 const w=fresh(),p=w.players.p=hero('mechanic')
 Object.assign(p,{x:930,y:910})
 const z:Mob={x:940,y:910,hp:100,cool:0}
 w.mobs=[z]
 const ally=w.players.ally=hero('medic')
 Object.assign(ally,{x:935,y:910,level:1})
 assert.equal(firstShotTarget(w,'p',{x:1,y:0},30,false),z)
 ally.level=0;ally.online=false
 assert.equal(firstShotTarget(w,'p',{x:1,y:0},30,false),z)
 ally.online=true;ally.hp=0
 assert.equal(firstShotTarget(w,'p',{x:1,y:0},30,false),z)
 ally.hp=100
 assert.equal(firstShotTarget(w,'p',{x:1,y:0},30,false),undefined)
 ally.track={lane:'bridge',deck:1}
 assert.equal(firstShotTarget(w,'p',{x:1,y:0},30,false),z)
 ally.online=false
 assert.equal(firstShotTarget(w,'p',{x:1,y:0},9,false),undefined)
 z.level=1
 assert.equal(firstShotTarget(w,'p',{x:1,y:0},30,false),undefined)
})

test('Выстрел · непрозрачная стена скрывает цель',()=>{
 const w=fresh(),p=w.players.p=hero('mechanic')
 Object.assign(p,{x:900,y:914})
 const z:Mob={x:900,y:911,hp:100,cool:0}
 w.mobs=[z]
 assert.equal(firstShotTarget(w,'p',{x:0,y:-1},30,false),undefined)
})
