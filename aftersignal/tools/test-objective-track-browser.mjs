import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene),id=randomUUID();world.players[id]=spawnHero(world,'mechanic');world.mobs=[]
await playtest({world,port:5366,production:true},async({open})=>{
 const a=await open('sandbox-goal',id),p=a.page
 assert.equal(a.world.rules.mode,'common');const b=p.locator('#objectiveTrack'),info=p.locator('#taskInfo')
 await b.waitFor();assert.equal(await b.getAttribute('aria-pressed'),'false');assert.match(await info.textContent(),/СВОБОДНОЕ ВЫЖИВАНИЕ/);assert.doesNotMatch(await info.textContent(),/Взять ключ/)
 await a.shot('free-survival-hud')
 await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');assert.match(await info.textContent(),/ЗЕЛЁНАЯ ЛАМПА/)
 await a.shot('optional-tracked-quest')
 assert.equal(await p.evaluate(()=>localStorage.getItem('rotline.objective.'+'osm-47.141,9.521~map')),'on')
 await b.click();assert.equal(await b.getAttribute('aria-pressed'),'false');assert.match(await info.textContent(),/СВОБОДНОЕ ВЫЖИВАНИЕ/)
 assert.equal(a.world.rules.mode,'common')
 console.log('Actual mapped sandbox defaults to unobtrusive HUD; player can reveal existing goal and toggle it off, preference persisted locally, world mode unchanged.')
})
