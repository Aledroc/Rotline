import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,canSleep} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.mobs=[];const p=world.players[id]=spawnHero(world,'mechanic')
const f=floorOf(scene,scene.plans.get(world.sites[4].plan)),bed=f.fixtures.find(v=>v.kind==='cot'&&!v.binding);assert.ok(bed);Object.assign(p,bed.stand);assert.ok(canSleep(world,p))
await playtest({world,port:5287},async({open})=>{
 const v=await open('real-bed',id);await v.page.bringToFront();const prompt=v.page.locator('#use .context-primary').filter({hasText:'Спать до 4 часов'});await prompt.waitFor();await v.shot('interior-bed-real-prompt');await prompt.click();await v.wait(p=>p.wake>0,'actual sleep begins from contextual action');await v.page.keyboard.press('t');await v.wait(p=>!p.wake,'actual same wake control');assert.equal(await v.page.locator('#actions').isVisible(),false);console.log('Real hospital cot uses native sleep instead of nonsensical read action; same T wake')
})
