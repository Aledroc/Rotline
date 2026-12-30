import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import {district,spawnHero,type Mob} from '../sim.ts'
import {beginGrasp} from '../infected/grapple.ts'
import {buildScene} from '../worldgen/loader.ts'
import {roomTest} from './room.ts'

for(const [mode,port] of [['resist',5253],['autoResist',5254]] as const){
 test('Захват WS · '+mode+' и устаревший пакет',async()=>{
  const scene=buildScene('training'),w=district('training',scene),id=randomUUID()
  const p=w.players[id]=spawnHero(w,'mechanic')
  Object.assign(p,{x:930,y:910})
  const mob:Mob={x:929.25,y:910,hp:100,cool:0,form:'ordinary'}
  w.mobs=[mob]
  assert.ok(beginGrasp(w,mob,id))
  const room=await roomTest(w,port)
  try{
   const client=await room.join(id)
   client.send({x:0,y:0,inputSeq:2,[mode]:true})
   client.send({x:0,y:0,inputSeq:1,[mode]:false})
   await room.until(()=>client.world!.mobs[0]?.grab?.locked===true,'Захват не сформировался')
   await room.until(()=>!client.world!.mobs[0]?.grab,'Нет освобождения')
   const after=room.read(),target=after.players[id]
   assert.equal(target.vital.exposures.filter(e=>e.kind==='bite').length,0)
   assert.ok(target.energy<100)
   assert.equal(after.mobs[0].grasp,undefined)
   await room.restart()
   const next=await room.join(id)
   assert.equal(next.world!.mobs[0].grab,undefined)
   assert.equal(room.read().players[id].vital.exposures.filter(e=>e.kind==='bite').length,0)
  }finally{await room.dispose()}
 })
}

test('Захват WS · напарник освобождает толчком',async()=>{
 const scene=buildScene('training'),w=district('training',scene),victim=randomUUID(),helper=randomUUID()
 w.players[victim]=spawnHero(w,'mechanic')
 w.players[helper]=spawnHero(w,'mechanic',1)
 Object.assign(w.players[victim],{x:930,y:910})
 Object.assign(w.players[helper],{x:928.3,y:910})
 const mob:Mob={x:929.25,y:910,hp:100,cool:0,form:'ordinary'}
 w.mobs=[mob]
 assert.ok(beginGrasp(w,mob,victim))
 const room=await roomTest(w,5255)
 try{
  const [patient,ally]=await Promise.all([victim,helper].map(id=>room.join(id)))
  await room.until(()=>patient.world!.mobs[0]?.grab?.locked===true,'Захват не сформировался')
  ally.send({x:1,y:0,key:'Space',inputSeq:1})
  await room.until(()=>!patient.world!.mobs[0]?.grab,'Толчок не освободил напарника')
  assert.equal(room.read().players[victim].vital.exposures.filter(e=>e.kind==='bite').length,0)
 }finally{await room.dispose()}
})
