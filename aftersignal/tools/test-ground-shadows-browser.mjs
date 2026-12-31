import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
const cases=[['osm-47.141,9.521~map','city',0],['47.14,9.52~forest','forest',0],['osm-47.141,9.521~map','night',(60-1100+1440)*50]]
for(const [i,[key,label,tick]] of cases.entries()){
 const scene=buildScene(key),world=district(key,scene),id=randomUUID();world.mobs=[]
 const actor=world.players[id]=spawnHero(world,'mechanic',0),spot=scene.map.spawn[0]
 assert.ok(clear(world,{...spot,level:0}));Object.assign(actor,spot,{level:0});world.t=tick
 await playtest({world,port:5369+i,production:true},async({open})=>{
  const v=await open('shadows-'+label,id)
  await v.wait((p,w)=>w.geo?.id===key&&p.level===0,'real district')
  await v.page.waitForTimeout(1000)
  await v.shot(label+'-shadow-angle0')
  await v.page.evaluate(()=>performance.clearMeasures('rotline.draw'))
  await v.page.keyboard.press('x')
  await v.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=35,undefined,{timeout:15000})
  const p95=await v.page.evaluate(()=>{const a=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b);return a[Math.ceil(a.length*.95)-1]})
  await v.shot(label+'-shadow-angle1')
  assert.equal(v.me.level,0);assert.ok(Math.hypot(v.me.x-spot.x,v.me.y-spot.y)<.2)
  console.log('ROTLINE_SHADOW_RENDER '+JSON.stringify({label,p95,tick:v.world.t}))
 })
}
