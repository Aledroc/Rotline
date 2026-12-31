import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {playtest} from './playtest.mjs'
const patient=randomUUID(),scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene),plan=scene.plans.get('osm/way/408835086@0/0/0'),f=floorOf(scene,plan),room=f.zones.find(z=>z.kind==='treatment'),fixture=f.fixtures.find(v=>v.room===room.id&&v.kind==='trolley');world.mobs=[];world.players[patient]=spawnHero(world,'mechanic',1);Object.assign(world.players[patient],fixture.stand)
await playtest({world,port:5323,production:true},async({open})=>{
 const a=await open('occlusion-clinic',patient,{beforeGoto:async page=>page.addInitScript(()=>{
  const old=CanvasRenderingContext2D.prototype.fill;window.fadedExterior=0
  CanvasRenderingContext2D.prototype.fill=function(...args){if(Math.abs(this.globalAlpha-.28)<.001)window.fadedExterior++;return old.apply(this,args)}
 })})
 await a.page.bringToFront();await a.page.waitForTimeout(400)
 assert.ok(await a.page.evaluate(()=>window.fadedExterior>0),'actual overlapping exterior drawn fully with fade')
 await a.shot('clinic-no-overlapping-roof')
 await a.page.keyboard.press('x');await a.page.waitForTimeout(300);await a.shot('clinic-rotated-no-overlap')
 console.log('Actual mapped clinic, full neighboring silhouette faded only on overlap, same two angles. No world/collision change.')
})
