import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

test('Конечности WS · отвергнуть неверную зону, сохранить попадание и падение',async()=>{
 const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
 w.players[id]=spawnHero(w,'mechanic')
 Object.assign(w.players[id],{x:930,y:910})
 const z:Mob={x:929.25,y:910,hp:100,cool:0,form:'ordinary',stagger:1000}
 w.mobs=[z]
 const room=await roomTest(w,5258)
 try{
  const c=await room.join(id),start=c.world!.t
  c.send({x:-1,y:0,key:'hit',inputSeq:1,hitZone:'wing'})
  await room.until(()=>c.world!.t>=start+5,'Проверка неверной зоны')
  assert.equal(c.world!.mobs[0].hp,100)
  c.send({x:-1,y:0,key:'hit',inputSeq:2,hitZone:'leftLeg'})
  await room.until(()=>c.world!.mobs[0].legs?.[0]===34,'Первое попадание')
  await room.until(()=>c.world!.players[id].cool===0,'Готовность к повтору')
  c.send({x:-1,y:0,key:'hit',inputSeq:3,hitZone:'leftLeg'})
  await room.until(()=>c.world!.mobs[0].legs?.[0]===45,'Второе попадание')
  await room.until(()=>c.world!.mobs[0].form==='crawling','Падение')
  await room.until(()=>room.read().mobs[0].form==='crawling','Сохранение ползания')
  await room.restart()
  const next=await room.join(id)
  assert.equal(next.world!.mobs[0].legs?.[0],45)
  assert.equal(next.world!.mobs[0].form,'crawling')
  assert.ok(next.world!.mobs[0].hp>0)
 }finally{await room.dispose()}
})
