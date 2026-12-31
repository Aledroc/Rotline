import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {planAt,waterAt} from '../worldgen/scene.ts'
import {floorOf} from '../interiors/layout.ts'
import {readyActor} from '../inventory/state.ts'
import {edges,leftNormal,axis,offset,lerp,inShape,distance2} from '../worldgen/shape.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene(OSM[0].map.id),world=district(scene.map.header.id,scene);world.mobs=[]
const ids=[...Array(4)].map(()=>randomUUID())
const cases=[['1056616220','single-home',1],['298497551','hospital',4],['28712183','setback',6]]
function outside(p){
 const spots=[]
 for(const e of edges(p.shape).filter(e=>!e.hole)){
  const mid=lerp(e.a,e.b,.5),n=leftNormal(axis(e.a,e.b)),inside=inShape(offset(mid,n,.1),p.shape)
  for(const dist of [2.4,4,6,9,12]){
   const q={...offset(mid,n,dist*(inside?-1:1)),level:0}
   if(!clear(world,q)||planAt(scene,q)||waterAt(scene,q,.32)||p.walls.some(e=>distance2(q,e.a,e.b)<2**2))continue
   const dx=q.x-p.anchor.x,dy=q.y-p.anchor.y
   // Camera quadrant 0: foremost visible side. Prefer a position which
   // places the actual building's silhouette near the centre, not behind us.
   spots.push({q,score:Math.abs(dx+dy)*2+Math.abs(dx-dy-18)+dist*.15+(dx-dy<0?120:0)})
  }
 }
 spots.sort((a,b)=>a.score-b.score);return spots[0]?.q??p.approach
}
for(const [i,[id,label,count]] of cases.entries()){
 const p=scene.plans.get('osm/way/'+id+'@0/0/0');assert.ok(p)
 const levels=scene.map.plans.filter(v=>v.building===p.building).map(v=>v.level).sort((a,b)=>a-b)
 assert.deepEqual(levels,Array.from({length:count},(_,i)=>i))
 const spot=outside(p);assert.ok(spot&&clear(world,spot)&&!planAt(scene,spot),label+' real street position')
 const hero=world.players[ids[i]]=spawnHero(world,'mechanic',i);Object.assign(hero,spot,{level:0});readyActor(world,ids[i]);console.log(label,p.id,'actual levels',levels.join(','),'street',spot)
}
const hospital=scene.plans.get('osm/way/298497551@0/0/0'),floor=floorOf(scene,hospital),steps=floor.fixtures.find(v=>v.link?.length>1&&clear(world,v.stand));assert.ok(steps)
const actor=world.players[ids[3]]=spawnHero(world,'medic',3);Object.assign(actor,steps.stand);readyActor(world,ids[3]);assert.equal(planAt(scene,actor)?.id,hospital.id)
await playtest({world,port:5389,production:true,viewport:{width:1600,height:1000}},async({open})=>{
 for(const [i,[id,label,count]] of cases.entries()){
  const v=await open('stack-street-'+label,ids[i]);await v.page.bringToFront();await v.wait(p=>p.level===0,'actual street on first floor');assert.equal(v.tiles.plans.filter(p=>p.building==='osm/way/'+id).length,count,'actual complete streamed stack (no inferred extra storeys)')
  await v.page.mouse.move(800,500);if(count>1)for(let k=0;k<5;k++)await v.page.mouse.wheel(0,100)
  await v.page.waitForTimeout(300);await v.shot('actual-osm-'+label+'-street-angle0')
  if(count>1){
   await v.page.evaluate(()=>performance.clearMeasures('rotline.draw'));await v.page.keyboard.press('x');await v.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=35,undefined,{timeout:15000})
   const p95=await v.page.evaluate(()=>{const a=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b);return a[Math.ceil(a.length*.95)-1]})
   await v.shot('actual-osm-'+label+'-street-angle1');console.log('Actual stacked draw '+label+' p95 '+p95.toFixed(2)+'ms, no FPS guarantee')
  }
  assert.equal(v.me.level,0)
 }
 const v=await open('stack-active-hospital',ids[3]);await v.page.bringToFront();await v.wait(p=>p.level===0,'actual occupied ground floor at stair');await v.page.mouse.move(800,500);for(let n=0;n<3;n++)await v.page.mouse.wheel(0,100)
 await v.shot('actual-osm-hospital-inside-ground')
 const choices=await v.hold();await choices.filter({hasText:'Подняться'}).first().click();await v.wait(p=>p.level===1,'real physical stairs into first upper storey',12000)
 await v.page.keyboard.press('Escape');await v.page.waitForTimeout(300);await v.shot('actual-osm-hospital-inside-upper')
 console.log('Actual native street render three authentic OSM families and physical hospital stair 0→1 with occupied cutaway.')
})
