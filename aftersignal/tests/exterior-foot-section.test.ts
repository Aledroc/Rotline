import test from 'node:test'
import assert from 'node:assert/strict'
import {exteriorFamilies,exteriorLayer,type ExteriorLayer} from '../district-stack.ts'
import {footSection,footLayerObstructs,footReveal,sectionOccluder,sectionSurface} from '../district-foot-section.ts'
import {projectionBounds,occupiedGhostSection} from '../district-cut.ts'
import {surface,inShape,type Shape} from '../worldgen/shape.ts'
import {around,type XY} from '../worldgen/spatial.ts'
import {landingAnchor} from '../worldgen/landing.ts'
import type {Scene,Position} from '../worldgen/scene.ts'
import {camera,highSectionWorld,lowSectionWorld,ids} from './exterior-foot-section-fixture.ts'
function actualLayers(scene:Scene,p:Position,k:number,quadrant:number){
 const xy=camera(p,k,quadrant),signs:XY={x:Math.sign(xy(1,0)[1]-xy(0,0)[1]),y:Math.sign(xy(0,1)[1]-xy(0,0)[1])}
 const families=exteriorFamilies(scene,around(p,110))
 return families.map(f=>{const layers=f.plans.map(q=>{const l=exteriorLayer(scene,f,q,0);return {...l,screen:projectionBounds(q.shape,xy,l.top,l.base)}}).filter(l=>l.screen.right>=-2*k&&l.screen.left<=1280+2*k&&l.screen.bottom>=-2*k&&l.screen.top<=720+3*k)
  const old=layers.some(l=>{const cover=(h:number)=>inShape({x:p.x+signs.x*h,y:p.y+signs.y*h},l.plan.shape);return cover(l.top)||(f.plans.length>1&&(cover(l.base)||cover((l.base+l.top)/2)))})
  return {f,layers,old,xy,signs,cut:old?footSection(layers,p,0,signs):undefined}
 })
}
test('actual lower exterior mass for real old ghosts, opaque caps are only actual shared slab, ordinary opposite and parked presence',async()=>{
 const low=lowSectionWorld(),p=low.world.players[ids[0]],rows=actualLayers(low.scene,p,35,0),cut=rows.filter(v=>v.cut)
 assert(cut.length,'real prior Vaduz parked scene contains an actual old broad ghost');assert(cut.some(v=>v.cut!.local||v.cut!.omitted>0))
 // The actual parked mud location's blocking family is taller than three
 // floors. Verify the genuinely separate short-house case at an existing
 // safe native approach rather than mislabeling the parked screenshot.
 let short:{id:string,storeys:number,point:Position,angle:number,cut:ReturnType<typeof footSection>}|undefined
 scan:for(const family of exteriorFamilies(low.scene,low.scene.map.header.bounds)){
  const storeys=family.frontier-family.minimum+1;if(family.minimum!==0||storeys>3)continue
  const ground=family.plans.find(p=>p.level===0&&p.usable),at=ground&&landingAnchor(low.scene,ground.id);if(!at)continue
  for(const angle of [0,1,2,3]){
   const project=camera(at,35,angle),signs={x:Math.sign(project(1,0)[1]-project(0,0)[1]),y:Math.sign(project(0,1)[1]-project(0,0)[1])},layers=family.plans.map(p=>exteriorLayer(low.scene,family,p,0))
   const old=layers.some(l=>{const cover=(h:number)=>inShape({x:at.x+signs.x*h,y:at.y+signs.y*h},l.plan.shape);return cover(l.top)||(storeys>1&&(cover(l.base)||cover((l.base+l.top)/2)))})
   const candidate=old?footSection(layers,at,0,signs):undefined;if(candidate){short={id:family.id,storeys,point:at,angle,cut:candidate};break scan}
  }
 }
 assert(short?.cut&&short.storeys<=3,'actual distinct low OSM house, real legal approach and old ghost matched');assert(short.cut.local||short.cut.omitted>0)
 const high=await highSectionWorld(),data=actualLayers(high.scene,high.anchor,21,0),towers=data.filter(v=>v.f.frontier-v.f.minimum+1===24&&v.cut?.omitted),before=JSON.stringify(towers.map(t=>t.f.plans))
 assert(towers.length,'same current actual 24-floor obstruction');for(const v of [...cut,...towers]){
  const f=v.cut!;assert(f.layers.length>0&&f.omitted===v.layers.length-f.layers.length);assert(f.layers.every(l=>l.plan.level<=f.cutAt));assert(f.layers.every(l=>v.layers.some(o=>o===l||o.plan===l.plan)))
  for(const l of f.layers){const cap=l.section??[],mask=sectionOccluder(l);assert.strictEqual(mask.plan,l.plan);assert.equal(mask.roofs.length,l.roofs.length+cap.length);assert(l.roofs.every((r,i)=>mask.roofs[i]===r));assert(cap.reduce((n,r)=>n+surface(r),0)+l.roofs.reduce((n,r)=>n+surface(r),0)<=surface(l.plan.shape)+1e-5);if(cap.length){assert.equal(l.plan.level,f.cutAt);assert(v.f.plans.some(p=>p.level===l.plan.level+1));assert.strictEqual(sectionSurface(l),sectionSurface(l),'immutable section cache')}}
  if(f.local){const own=footReveal(towers.includes(v)?high.anchor:p,v.xy,towers.includes(v)?21:35),extent=own.screen;assert(extent.right-extent.left<35*4);const b=f.layers[0].screen!;const r=occupiedGhostSection(own,b,1280,720);if(r)assert(r.right-r.left<35*4)}
 }
 assert.equal(JSON.stringify(towers.map(t=>t.f.plans)),before,'no changes to actual tower geometry');const opposite=actualLayers(high.scene,high.anchor,21,2)
 assert(towers.some(v=>!opposite.find(o=>o.f.id===v.f.id)?.cut),'opposite real view does not cut same tower');assert(low.world.players[ids[1]]&&low.world.roadVehicles!.length===11&&low.world.roadVehicles!.every(v=>!v.driver),'genuine parked vehicles+peer remain')
 console.log('ROTLINE_Q13_ACTUAL_SECTION_GEOMETRY '+JSON.stringify({vaduz:cut.map(v=>({id:v.f.id,storeys:v.f.frontier-v.f.minimum+1,...pick(v.cut!)})),short:{id:short.id,storeys:short.storeys,point:short.point,angle:short.angle,...pick(short.cut)},krasnodar:towers.map(v=>({id:v.f.id,...pick(v.cut!)})),unchangedMap:true}))
})
function pick(c:NonNullable<ReturnType<typeof footSection>>){return {first:c.firstBlocked,cutAt:c.cutAt,local:c.local,kept:c.layers.length,omitted:c.omitted}}
test('geometry guard: courtyard remains a hole, true lower/upper intersection and terrace, unsupported levels/no lower fail closed',()=>{
 const fixture=lowSectionWorld(),native=fixture.scene.map.plans.find(p=>p.level===0)!,shape:Shape=[[[0,0],[12,0],[12,12],[0,12]],[[4,4],[4,8],[8,8],[8,4]]],plan={...native,shape,bounds:{left:0,right:12,bottom:0,top:12}},roof:ExteriorLayer={plan,base:0,top:3.1,roofs:[shape]}
 // A short ray fully inside the genuine hole is clear; crossing its edge is not.
 const short={...roof,top:.4,base:0};assert(!footLayerObstructs(short,{x:6,y:6},{x:1,y:-1}));assert(footLayerObstructs(short,{x:7.7,y:6},{x:1,y:-1}))
 const upper={...roof,plan:{...plan,level:1},base:3.1,top:6.2};assert.equal(footSection([upper],{x:-1,y:6},0,{x:1,y:-1}),undefined);assert.equal(footSection([roof],{x:-1,y:6},1,{x:1,y:-1}),undefined)
 const lower={...roof,roofs:[[[[0,0],[3,0],[3,12],[0,12]]]] as Shape[]};const cap=sectionSurface(lower);assert(Math.abs(cap.reduce((n,r)=>n+surface(r),0)+surface(lower.roofs[0])-surface(shape))<1e-6);assert(!cap.some(r=>inShape({x:6,y:6},r)),'courtyard not filled by section')
 assert(!footLayerObstructs(roof,{x:-1,y:6},{x:0,y:1}))
})
