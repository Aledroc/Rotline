import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),ids=Array.from({length:3},randomUUID),cases=[['hospital','cot'],['laundry','cold'],['warehouse','pallet']];world.mobs=[]
for(const [i,[kind,fixture]] of cases.entries()){
 const plan=scene.map.plans.find(p=>p.kind===kind&&p.level===0&&floorOf(scene,p)?.fixtures.some(v=>v.kind===fixture)),f=plan&&floorOf(scene,plan);assert.ok(f)
 const v=f.fixtures.find(v=>v.kind===fixture&&clear(world,v.stand));assert.ok(v)
 const p=world.players[ids[i]]=spawnHero(world,'mechanic',i);Object.assign(p,v.stand);assert.equal(zoneAt(f,p).id,v.room)
}
await playtest({world,port:5286},async({open})=>{
 for(const [i,[kind,fixture]] of cases.entries()){
  const v=await open('interior-'+kind,ids[i]);await v.page.bringToFront();await v.page.waitForTimeout(300)
  // Use real camera zoom and turn, not injected renderer hooks.
  await v.page.mouse.wheel(0,-510);await v.page.waitForTimeout(200);await v.shot('interior-'+fixture+'-0')
  await v.page.evaluate(()=>performance.clearMeasures('rotline.draw'));await v.page.keyboard.press('x');await v.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=60,undefined,{timeout:15000})
  const metric=await v.page.evaluate(()=>{const a=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b);return {p50:a[Math.floor(a.length*.5)],p95:a[Math.ceil(a.length*.95)-1],frames:a.length,max:a.at(-1)}})
  console.log('ROTLINE_INTERIOR_DETAIL '+JSON.stringify({kind,fixture,...metric}));await v.shot('interior-'+fixture+'-1');assert.equal(v.me.level,0)
 }
})
