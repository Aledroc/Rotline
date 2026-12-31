import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {planAt} from '../worldgen/scene.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.mobs=[];const hero=world.players[id]=spawnHero(world,'mechanic')
let start
for(let y=958;y<=963&&!start;y++)for(let x=1020;x<=1035&&!start;x++){const q={x,y,level:0};if(clear(world,q)&&clear(world,{x:x+2,y,level:0})&&!planAt(scene,q))start=q}assert.ok(start);Object.assign(hero,start)
await playtest({world,port:5296},async({open})=>{
 const v=await open('no-noise-rings',id,{beforeGoto:async page=>page.addInitScript(()=>{
  const ellipse=CanvasRenderingContext2D.prototype.ellipse;globalThis.noiseRingPaints=0
  CanvasRenderingContext2D.prototype.ellipse=function(...args){if(['#ffcf89','#ff5949'].includes(this.strokeStyle))globalThis.noiseRingPaints++;return ellipse.apply(this,args)}
 })});await v.page.bringToFront();await v.page.evaluate(()=>{globalThis.noiseRingPaints=0});const x=v.me.x,y=v.me.y
 await v.page.keyboard.down('d');await v.wait((p,w)=>Math.hypot(p.x-x,p.y-y)>.4&&w.events.some(e=>e.type==='step'),'real movement and audible step event');await v.shot('walking-without-noise-rings');await v.page.keyboard.up('d');await v.page.waitForTimeout(250);assert.equal(await v.page.evaluate(()=>globalThis.noiseRingPaints),0,'no technical sound circles painted')
 console.log('Actual walking and live step events preserved, zero sound debug ellipses drawn')
})
