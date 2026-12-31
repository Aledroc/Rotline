import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()];world.mobs=[]
for(const [i,id] of ids.entries()){const p=world.players[id]=spawnHero(world,'mechanic',i);const q={x:1025+i*2,y:962,level:0};assert.ok(clear(world,q));Object.assign(p,q)}
await playtest({world,port:5290},async({open})=>{
 const a=await open('flow-a',ids[0],{query:'&flow=1',beforeGoto:async page=>page.addInitScript(()=>{
  const send=WebSocket.prototype.send;globalThis.holdFrameAck=false
  WebSocket.prototype.send=function(data){if(globalThis.holdFrameAck&&typeof data==='string'){try{const packet=JSON.parse(data);if(Object.hasOwn(packet,'frameAck')){delete packet.frameAck;data=JSON.stringify(packet)}}catch{}}return send.call(this,data)}
 })}),b=await open('flow-b',ids[1],{})
 await a.page.bringToFront();await a.page.waitForTimeout(300)
 await a.page.evaluate(()=>{globalThis.holdFrameAck=true});await a.page.waitForTimeout(350)
 const frozen=a.frames,other=b.frames,start={x:a.me.x,y:a.me.y};await a.page.keyboard.down('d');await a.page.waitForTimeout(300);await a.page.keyboard.up('d');await a.page.waitForTimeout(150)
 assert.equal(a.frames,frozen,'unacknowledged snapshots must be bounded');assert.ok(b.frames>other+3,'legacy client still receives ticks')
 await a.page.evaluate(()=>{globalThis.holdFrameAck=false});await a.wait(p=>Math.hypot(p.x-start.x,p.y-start.y)>.15&&a.frames>frozen,'authoritative movement while flow stalled')
 await a.page.waitForTimeout(350);const last={x:a.me.x,y:a.me.y};await a.page.waitForTimeout(250);assert.ok(Math.hypot(a.me.x-last.x,a.me.y-last.y)<.06,'released input stopped')
 await a.shot('frame-flow-resumed');console.log('Two actual browser profiles: bounded unacknowledged frames, legacy unaffected, authoritative input survives backpressure, release and resume')
})
