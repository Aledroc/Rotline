import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {streamState} from '../worldgen/sync.ts'
import {cells,around} from '../worldgen/spatial.ts'
import {readyActor} from '../inventory/state.ts'
import {localMotionGrant} from '../network/local-motion-grant.ts'
import {playtest} from './playtest.mjs'
const inputDelay=Number(process.env.ROTLINE_PLAYTEST_LATENCY??120)
assert.ok(Number.isInteger(inputDelay)&&inputDelay>=0&&inputDelay<=500,'test-only input delay')
const scene=buildScene('training'),world=district('training',scene)
const id=randomUUID(),other=randomUUID(),p=world.players[id]=spawnHero(world,'medic',0)
readyActor(world,id)
Object.assign(p,{online:true,hp:100,water:100,food:100,energy:100,level:0})
p.motion.crouch=0
const tiles=streamState(),input={x:0,y:0,run:false,slow:false,tiles}
let found=false
search:for(let y=962;y<=982;y++)for(let x=998;x<=1028;x++){
 Object.assign(p,{x,y})
 tiles.ready=new Set(cells(around(p,4)));tiles.warm=new Set(tiles.ready);tiles.serial=1
 if(localMotionGrant(world,id,input,1,new Set())){found=true;break search}
}
assert.ok(found,'fixture requires genuinely eligible outdoor ground')
const b=world.players[other]=spawnHero(world,'medic',0)
Object.assign(b,{x:p.x+2,y:p.y+2,level:0})
readyActor(world,other)
world.mobs=[]
await playtest({world,port:5268},async({open})=>{
 const sent=[]
 const a=await open('prediction',id,{query:'&prediction=grant',beforeGoto:async page=>{
  page.on('websocket',socket=>{
   if(new URL(socket.url()).pathname!=='/play')return
   socket.on('framesent',({payload})=>{const frame=JSON.parse(payload.toString());if(Number.isSafeInteger(frame.inputSeq)&&!frame.key)sent.push(frame)})
  })
  await page.addInitScript(delay=>{
   const send=WebSocket.prototype.send
   WebSocket.prototype.send=function(data){
    let frame
    try{frame=typeof data==='string'?JSON.parse(data):null}catch{}
    if(frame&&Number.isSafeInteger(frame.inputSeq)&&!frame.key){
     const ws=this
     setTimeout(()=>{if(ws.readyState===1)send.call(ws,data)},delay)
     return
    }
    return send.call(this,data)
   }
  },inputDelay)
 }})
 const legacy=await open('confirmed',other,{query:'&prediction=0'})
 const page=a.page
 await page.bringToFront()
 // establish a neutral acknowledged command and a fresh private grant
 await page.keyboard.press('d')
 await a.wait((me,w)=>w.motionGrant&&w.motionGrant.control.x===0&&w.motionGrant.control.y===0,'neutral outdoor motion grant')
 await page.waitForTimeout(100)
 await page.keyboard.press('i');await page.locator('#kit .holdings').waitFor();await page.mouse.move(640,560)
 await a.wait((me,w)=>w.motionGrant&&w.motionGrant.control.x===0&&w.motionGrant.control.y===0,'grant with pinned windows')
 const initial={x:a.me.x,y:a.me.y,ack:a.world.inputAck}
 assert.equal(legacy.world.motionGrant,undefined)
 await page.evaluate(()=>performance.clearMarks('rotline.predicted'))
 await page.keyboard.down('d')
 // Evidence comes from the real rendered camera pose, not a server-side simulation.
 await page.waitForFunction(({x,y,ack})=>performance.getEntriesByName('rotline.predicted').some(({detail:d})=>d.authoritativeX===x&&d.authoritativeY===y&&d.seq>d.ack&&Math.hypot(d.x-x,d.y-y)>.001),initial,{timeout:3500})
 const evidence=await page.evaluate(({x,y,ack})=>performance.getEntriesByName('rotline.predicted').map(e=>e.detail).find(d=>d.authoritativeX===x&&d.authoritativeY===y&&d.seq>d.ack&&Math.hypot(d.x-x,d.y-y)>.001),initial)
 await a.wait(me=>Math.hypot(me.x-initial.x,me.y-initial.y)>.03,'authoritative movement follows delayed control')
 const marker=sent.at(-1)?.inputSeq??0
 await page.keyboard.up('d')
 await a.wait((me,w)=>{
  const released=sent.find(v=>v.inputSeq>marker&&v.x===0&&v.y===0)
  return released&&w.inputAck>=released.inputSeq&&w.motionGrant&&w.motionGrant.control.x===0&&w.motionGrant.control.y===0
 },'authoritative ACK of actual delayed release packet')
 const frozen={x:a.me.x,y:a.me.y}
 await page.waitForTimeout(450)
 assert.equal(a.me.x,frozen.x);assert.equal(a.me.y,frozen.y)
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
 assert.ok(await page.locator('#kit .holdings').isVisible());await a.shot('prediction-outdoor-pinned-inventory')
 console.log('Rotline confirmed client prediction before delayed input ACK',JSON.stringify({inputDelay,evidence}))
})
