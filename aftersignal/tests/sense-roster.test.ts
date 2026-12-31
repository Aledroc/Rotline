import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {detect,createSenseRoster} from '../infected/perception.ts'

test('Exact sensed player broad phase · spread, dense fallback, live health and ordered progress',()=>{
 const scene=buildScene('training'),w=district('training',scene)
 const anchors=[{x:930,y:910},{x:1013.7,y:971},{x:1060,y:920},{x:940,y:980}]
 for(let i=0;i<64;i++){
  const id='sense-'+i,a=anchors[i%anchors.length],p=w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i)
  Object.assign(p,{x:a.x+((i>>2)%4)*.7,y:a.y+Math.floor(i/16)*.8,level:i%13===0?1:0,online:i%11!==0,hp:i%9===0?0:100})
  p.motion.crouch=i%5===0?1:0
 }
 const players=Object.entries(w.players),indexed=createSenseRoster(players)
 assert.ok(indexed)
 const positions=[...anchors,{x:930+24,y:910},{x:1050,y:1000},{x:1000,y:910}]
 assert.ok(positions.some(p=>indexed.nearby(p,24)!==undefined))
 const progress:Record<string,number>={departed:.456}
 for(let i=63;i>=0;i-=3)progress['sense-'+i]=i%2?.99:.015
 for(const [i,p] of positions.entries()){
  const full:Mob={...p,level:0,hp:100,cool:0,sight:{yaw:i*.7,progress:{...progress}}}
  const fast=structuredClone(full)
  for(const time of [0,1,2,6000,6001,6002]){
   w.t=time;w.driver=time%2?'sense-13':'sense-1'
   w.players['sense-3'].hp=time%2?100:0
   w.players['sense-4'].online=time%2===0
   assert.equal(detect(w,fast,players,indexed),detect(w,full,players))
   assert.equal(JSON.stringify(fast.sight),JSON.stringify(full.sight),'ordered state and last-seen must be identical')
  }
 }
 // Rebuild after authoritative player movement; clustered workloads use original.
 for(const [,p] of players)Object.assign(p,{x:930,y:910,level:0})
 assert.equal(createSenseRoster(players),undefined)
 assert.equal(createSenseRoster(players.slice(0,8)),undefined)
})
