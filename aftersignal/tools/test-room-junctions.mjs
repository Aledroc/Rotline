import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {axis,leftNormal,offset,inShape} from '../worldgen/shape.ts'
import {pointOf,traversable,localWalls} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.mobs=[];const hero=world.players[id]=spawnHero(world,'mechanic')
let chosen
for(const plan of scene.map.plans){if(plan.level||!plan.entry)continue;const f=floorOf(scene,plan);if(!f?.facade)continue
 for(const e of f.facade.filter(e=>e.kind==='window'&&f.walls.some(p=>p.facadeJamb&&p.id.startsWith(e.id+'/pier/'))&&distance(e.a,e.b)>.65)){
  const q=pointOf(e),n=leftNormal(axis(e.a,e.b));for(const sign of [-1,1]){const p={...offset(q,n,.85*sign),level:0};if(!inShape(p,plan.shape)||!clear(world,p)||!traversable(scene,world,p,{...q,level:0},'hand',e.id))continue;Object.assign(hero,p);if(!localWalls(world,hero).some(w=>w.id===e.id&&w.kind==='window'))continue;chosen={plan,e,p};break}if(chosen)break
 }if(chosen)break
}
assert.ok(chosen,'reachable real pane next to solid pier')
await playtest({world,port:5293},async({open})=>{
 const v=await open('room-junction',id);await v.page.bringToFront();await v.page.mouse.wheel(0,-510);await v.page.waitForTimeout(250);await v.shot('actual-room-junction')
 const buttons=await v.hold();await buttons.filter({hasText:'Открыть окно'}).first().click();await v.wait((p,w)=>w.geo.changes[chosen.e.id]?.open,'actual clear pane opens');await v.shot('actual-open-pane')
 await v.page.keyboard.press('m');await v.page.keyboard.press('Tab');await v.page.waitForTimeout(250);await v.shot('actual-room-plan');await v.page.keyboard.press('m');assert.equal(v.me.level,0)
 console.log('Actual Chromium: chosen physical pane next to opaque junction opens via E menu; real floor plan and projected view')
})
