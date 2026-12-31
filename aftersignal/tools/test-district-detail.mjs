import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {planAt,traversable,waterAt} from '../worldgen/scene.ts'
import {distance2} from '../worldgen/shape.ts'
import {approachFor,roofClass,roofDetail} from '../district-detail.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID(),randomUUID()]
world.mobs=[]
const roles=['home','industry','civic'],used=new Set()
for(const [i,role] of roles.entries()){
 const valid=(a,b)=>!planAt(scene,a)&&!planAt(scene,b)&&!waterAt(scene,a,.32)&&!waterAt(scene,b,.32)&&traversable(scene,{sites:[]},a,b,'walk')
 const plans=scene.map.plans.filter(p=>p.level===0&&p.usable&&roofClass(p)===role&&p.approach&&!used.has(p.building))
 let spot,chosen
 for(const p of plans){
  const a=p.approach
  if(!a||!roofDetail(p).marks)continue
  const path=approachFor(scene,p,valid)
  for(const q of [...(path?[path.points.at(-1)]:[]),{x:a.x+2.7,y:a.y},{x:a.x-2.7,y:a.y},{x:a.x,y:a.y+2.7},{x:a.x,y:a.y-2.7}]){
   if(!clear(world,q)||planAt(scene,q)||waterAt(scene,q)||!traversable(scene,{sites:[]},a,q,'walk')||
      p.walls.some(e=>distance2(q,e.a,e.b)<2.1**2))continue
   spot=q;chosen=p;break
  }
  if(chosen)break
 }
 assert.ok(chosen&&spot,role+' accessible exterior')
 used.add(chosen.building)
 const actor=world.players[ids[i]]=spawnHero(world,'mechanic',i)
 Object.assign(actor,{...spot,level:0});console.log(role,chosen.id,spot)
}
await playtest({world,port:5269},async({open})=>{
 for(const [i,role] of roles.entries()){
  const v=await open('district-detail-'+role,ids[i])
  await v.page.bringToFront()
  await v.wait((p,w)=>w.geo?.id==='training'&&p.level===0,'real district')
  // Render the live native game in each quarter-turn; camera x/y is not
  // written by the test. No test hooks, no injected sprites or map shapes.
  await v.page.waitForTimeout(300)
  await v.shot('district-detail-'+role+'-0')
  await v.page.evaluate(()=>performance.clearMeasures('rotline.draw'))
  await v.page.keyboard.press('x')
  await v.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=60,undefined,{timeout:15000})
  const profile=await v.page.evaluate(()=>{const a=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b);return {frames:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1),heapMiB:Math.round(performance.memory.usedJSHeapSize/1048576)}})
  console.log('ROTLINE_DISTRICT_RENDER '+JSON.stringify({role,...profile}))
  await v.shot('district-detail-'+role+'-1')
  assert.equal(v.me.level,0)
 }
 console.log('Three real role-specific exteriors, each in two camera directions; geometry remains server-authoritative')
})
