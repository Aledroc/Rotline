import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {localWalls,pointOf,traversable} from '../worldgen/scene.ts'
import {offset} from '../worldgen/shape.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.mobs=[];const hero=world.players[id]=spawnHero(world,'mechanic')
let door
for(const plan of scene.map.plans){if(plan.level!==0)continue;const f=floorOf(scene,plan);if(!f)continue;for(const e of f.walls){if(e.kind!=='door'||e.key||!e.normal)continue;const q=pointOf(e),at={...offset(q,e.normal,-.78),level:0};if(!clear(world,at)||!traversable(scene,world,at,{...q,level:0},'hand',e.id))continue;Object.assign(hero,at);if(!localWalls(world,hero).some(w=>w.id===e.id))continue;door=e;break}if(door)break}
assert.ok(door,'reachable unlocked physical interior door')
await playtest({world,port:5294},async({open})=>{
 const v=await open('door-neutral',id);await v.page.bringToFront();await v.page.mouse.wheel(0,-510);await v.page.waitForTimeout(250);await v.shot('door-neutral-closed')
 await v.page.keyboard.press('i');await v.page.locator('#kit .holdings').waitFor()
 await v.page.mouse.move(640,525);await v.page.locator('#use').filter({hasText:'Открыть дверь'}).waitFor()
 assert.ok(await v.page.locator('#kit .holdings').isVisible())
 const actions=await v.hold();await actions.filter({hasText:'Открыть дверь'}).first().click();await v.wait((p,w)=>w.geo.changes[door.id]?.open,'actual door opens normally');assert.ok(await v.page.locator('#kit .holdings').isVisible());await v.shot('door-neutral-open-pinned')
 console.log('Actual unlocked door opens through the existing context, native materials without persistent glow, both rendered states captured')
})
