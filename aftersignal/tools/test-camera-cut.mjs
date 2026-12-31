import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.mobs=[];const hero=world.players[id]=spawnHero(world,'mechanic')
const plan=scene.plans.get(world.sites[0].plan),f=floorOf(scene,plan);assert.ok(f?.facade);const zone=f.zones.find(z=>z.kind!=='hall'&&clear(world,z.centre));assert.ok(zone);Object.assign(hero,zone.centre)
await playtest({world,port:5297},async({open})=>{
 const v=await open('camera-cut',id);await v.page.bringToFront();await v.page.mouse.wheel(0,-510);await v.page.waitForTimeout(200)
 for(let n=0;n<4;n++){await v.shot('same-facade-cut-'+n);if(n<3){await v.page.keyboard.press('x');await v.page.waitForTimeout(190)}}
 assert.equal(v.me.level,0);assert.ok(Math.hypot(v.me.x-zone.centre.x,v.me.y-zone.centre.y)<.05);console.log('Actual cutaway of real room with windows rendered in four camera directions, no movement/input change')
})
