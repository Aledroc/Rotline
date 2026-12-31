import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {playtest} from './playtest.mjs'
// Actual seeded districts and camera turns, baseline runs the same script
// with no visual test hooks or fixture-only decor.
const cases=[['training','training'],['47.14,9.52~forest','forest'],['osm-47.141,9.521~map','city']]
for(const [i,[key,label]] of cases.entries()){
 const scene=buildScene(key),world=district(key,scene),id=randomUUID();world.mobs=[]
 const actor=world.players[id]=spawnHero(world,'mechanic',0),spot=scene.map.spawn[0];assert.ok(clear(world,{...spot,level:0}));Object.assign(actor,spot,{level:0})
 await playtest({world,port:5280+i},async({open})=>{
  const v=await open('flora-'+label,id);await v.page.bringToFront();await v.wait((p,w)=>w.geo?.id===key&&p.level===0,'real district')
  await v.page.waitForTimeout(1000)
  await v.shot('flora-'+label+'-0')
  await v.page.evaluate(()=>performance.clearMeasures('rotline.draw'))
  await v.page.keyboard.press('x');await v.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=80,undefined,{timeout:15000})
  const profile=await v.page.evaluate(()=>{const a=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b);return {frames:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1),heapMiB:Math.round(performance.memory.usedJSHeapSize/1048576)}})
  console.log('ROTLINE_FLORA_RENDER '+JSON.stringify({region:label,...profile}));await v.shot('flora-'+label+'-1');assert.equal(v.me.level,0)
  assert.ok(Math.hypot(v.me.x-spot.x,v.me.y-spot.y)<.2,'camera turn does not reposition actor')
 })
}
