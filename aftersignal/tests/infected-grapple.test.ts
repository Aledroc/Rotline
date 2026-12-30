import assert from 'node:assert/strict'
import test from 'node:test'
import {beginGrasp,held} from '../infected/grapple.ts'
import {identifyMob} from '../characters/defence.ts'
import {personal} from '../inventory/actors.ts'
import {issue} from '../inventory/ledger.ts'
import {localHit,protection} from '../survival/trauma.ts'
import {action,tick,type Mob} from '../sim.ts'
import {restore} from '../persistence.ts'
import {stream} from '../worldgen/spatial.ts'
import {scene,ward} from './ward.ts'

function encounter(count=1){
 const setup=ward(count),{w,p}=setup
 Object.assign(p,{x:930,y:910})
 const z:Mob={x:929.25,y:910,hp:100,cool:0,form:'ordinary'}
 w.mobs=[z]
 assert.ok(beginGrasp(w,z,'p'))
 return {...setup,z}
}
test('Захват · подготовка 0,8 с, равные ручное и автоматическое сопротивления',()=>{
 const samples=[]
 for(const mode of ['resist','autoResist'] as const){
  const {w,p,z,inputs}=encounter()
  inputs.get('p')![mode]=true
  for(let i=0;i<15;i++)tick(w,inputs)
  assert.equal(held(w,'p'),false)
  tick(w,inputs)
  assert.ok(held(w,'p'))
  const position={x:p.x,y:p.y}
  inputs.get('p')!.x=1
  tick(w,inputs)
  assert.deepEqual({x:p.x,y:p.y},position)
  inputs.get('p')!.x=0
  while(z.grasp&&w.t<100)tick(w,inputs)
  assert.equal(z.grasp,undefined)
  assert.equal(p.vital.exposures.length,0)
  samples.push({t:w.t,energy:p.energy})
 }
 assert.deepEqual(samples[0],samples[1])
 assert.ok(samples[0].t>=28&&samples[0].t<=52)
})
test('Захват · отход, две хватки, работающая рука и помощь напарника',()=>{
 const {w,p,q,z,inputs}=encounter(2)
 Object.assign(q,{x:928.3,y:910})
 const m2:Mob={x:929.3,y:910.2,hp:100,cool:0},m3:Mob={x:929.4,y:909.8,hp:100,cool:0}
 w.mobs.push(m2,m3)
 assert.ok(beginGrasp(w,m2,'p'))
 assert.equal(beginGrasp(w,m3,'p'),false)
 m3.arms=[45,45]
 assert.equal(beginGrasp(w,m3,'q'),false)
 action(w,'q','Space',{x:1,y:0})
 for(let i=0;i<4;i++)tick(w,inputs)
 assert.ok(!z.grasp||!m2.grasp)
 p.x+=3
 tick(w,inputs)
 assert.ok(w.mobs.every(m=>!m.grasp))
})
test('Захват · прерывание удержания сбрасывает сопротивление',()=>{
 const {w,z,inputs}=encounter()
 inputs.get('p')!.resist=true
 for(let i=0;i<20;i++)tick(w,inputs)
 assert.ok(z.grasp!.progress>0)
 inputs.get('p')!.resist=false
 tick(w,inputs)
 assert.equal(z.grasp!.progress,0)
})
test('Ползущий · рабочая рука позволяет захватить и укусить за ногу',()=>{
 const {w,s,p,z,inputs}=encounter()
 z.form='crawling'
 w.rules.spread='strict'
 const uid=identifyMob(w,z),fraction=localHit(1,protection(w,'p',8),0)
 for(let i=0;i<1000;i++){
  s.seed='crawling-bite-'+i
  if(stream(s.seed,'bite','p/1/'+uid,0)()<fraction)break
 }
 assert.ok(stream(s.seed,'bite','p/1/'+uid,0)()<fraction)
 for(let i=0;i<56;i++)tick(w,inputs)
 assert.ok(p.vital.exposures.some(e=>e.kind==='bite'&&e.zone>=6))
 assert.equal(p.body.slice(0,6).some(part=>part.trauma>0),false)
})
test('Укус · отдельная проверка слоя одежды и непроникновение без заражения',()=>{
 for(const protectedBite of [false,true]){
  const {w,s,p,z,inputs}=encounter()
  w.rules.spread='strict'
  const uid=identifyMob(w,z)
  if(protectedBite)issue(s,personal(s,'p','body'),'guard_08')
  const layers=protection(w,'p',2),fraction=localHit(1,layers,0)
  if(protectedBite){
   assert.ok(fraction<1)
   for(let i=0;i<1000;i++){
    s.seed='blocked-'+i
    if(stream(s.seed,'bite','p/1/'+uid,0)()>=fraction)break
   }
   assert.ok(stream(s.seed,'bite','p/1/'+uid,0)()>=fraction)
  }
  for(let i=0;i<56;i++)tick(w,inputs)
  assert.equal(z.grasp,undefined)
  assert.equal(p.vital.exposures.filter(e=>e.kind==='bite').length,protectedBite?0:1)
  assert.equal(!!p.vital.syndrome,!protectedBite)
  assert.ok(p.body[2].trauma>0)
 }
})
test('Захват · прогресс сохраняется, другой жизни и отключённому игроку не передаётся',()=>{
 const {w,z,inputs}=encounter()
 inputs.get('p')!.resist=true
 for(let i=0;i<20;i++)tick(w,inputs)
 const original=structuredClone(z.grasp)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.deepEqual(next.mobs[0].grasp,original)
 next.players.p.online=true
 next.players.p.vital.life++
 tick(next,inputs)
 assert.equal(next.mobs[0].grasp,undefined)
 assert.equal(held(next,'p'),false)
 w.players.p.online=false
 tick(w,inputs)
 assert.equal(z.grasp,undefined)
})
