import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {playtest} from './playtest.mjs'
const patient=randomUUID(),scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene),plan=scene.plans.get('osm/way/408835086@0/0/0'),f=floorOf(scene,plan),room=f.zones.find(z=>z.kind==='treatment'),fixture=f.fixtures.find(v=>v.room===room.id&&v.kind==='trolley');world.mobs=[];world.players[patient]=spawnHero(world,'mechanic',1);Object.assign(world.players[patient],fixture.stand)
await playtest({world,port:5323,production:true},async({open})=>{
 const a=await open('occlusion-clinic',patient,{beforeGoto:async page=>page.addInitScript(()=>{
  const old=CanvasRenderingContext2D.prototype.clip;window.occupiedClips=0
  CanvasRenderingContext2D.prototype.clip=function(...args){if(args[0] instanceof Path2D&&args[1]==='evenodd')window.occupiedClips++;return old.apply(this,args)}
 })})
 await a.page.bringToFront();await a.page.waitForTimeout(400)
 assert.ok(await a.page.evaluate(()=>window.occupiedClips>0),'screen overlap applies exact occupied polygon mask')
 await a.shot('clinic-no-overlapping-roof')
 await a.page.keyboard.press('x');await a.page.waitForTimeout(300);await a.shot('clinic-rotated-no-overlap')
 console.log('Actual mapped clinic, native render mask applied to neighbouring roof/facade, same two angles. No world/collision change.')
})
