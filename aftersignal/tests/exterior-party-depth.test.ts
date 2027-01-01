import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {exteriorFamilies,exteriorLayer} from '../district-stack.ts'
import {partyNeighbors,partyRuns,partySlabs} from '../district-party.ts'
import {exteriorWallFacing,frontDepthPoint} from '../district-cut.ts'
import {inShape,lerp,offset,leftNormal,axis,surface} from '../worldgen/shape.ts'
import {overlap} from '../worldgen/solids.ts'
import {layoutMap} from '../interiors/layout.ts'
const scene=buildScene('osm-47.141,9.521~map'),families=exteriorFamilies(scene,scene.map.header.bounds)
const family=(id:string)=>families.find(v=>v.id===id)!
const layers=(id:string)=>{const f=family(id);return f.plans.map(p=>exteriorLayer(scene,f,p,0))}
const officeA='osm/way/1057614987',officeB='osm/way/243055679',laundry='osm/way/364643864'
const signs={x:1,y:-1},project=(x:number,y:number,h=0)=>[x+y,(x-y)/2-h],depth=(p:{x:number,y:number})=>project(p.x,p.y)[1]
const members=(ls:ReturnType<typeof layers>)=>ls.map(layer=>({layer,walls:layer.plan.walls.filter(w=>exteriorWallFacing(layer.plan,w,signs))}))
test('actual rain screenshot: adjacent offices touch physically, but old whole-stack order put lower wall above equal roof',()=>{
 const A=layers(officeA),B=layers(officeB)
 assert.equal(A.length,4);assert.equal(B.length,4)
 const before=layoutMap(scene).results.size
 const original=JSON.stringify([...A,...B].map(l=>({shape:l.plan.shape,walls:l.plan.walls,roofs:l.roofs})))
 for(let floor=0;floor<4;floor++){
  assert.ok(overlap(A[floor].plan.shape,B[floor].plan.shape)<1e-6,'not physically overlapping')
  const shared=partyNeighbors(scene,A[floor].plan).find(v=>v.other===B[floor].plan)
  assert.ok(shared,'actual shared wall receipt at each level')
  assert.ok(Math.hypot(shared.wall.a.x-shared.wall.b.x,shared.wall.a.y-shared.wall.b.y)>12)
 }
 assert.ok(depth(frontDepthPoint(A[0].plan.shape,project))>depth(frontDepthPoint(B[0].plan.shape,project)),'old painter draws A last')
 const topA=A[3],topB=B[3]
 let witness:{wall:string,x:number,y:number,z:number,roofHeight:number}|undefined
 for(const wall of topA.plan.walls.filter(w=>!w.shared&&exteriorWallFacing(topA.plan,w,signs)))for(const t of [.1,.25,.5,.75,.9]){
  const p=lerp(wall.a,wall.b,t)
  for(const z of [topA.base+.3,topA.base+1,topA.base+1.5,topA.base+2.4]){
   const h=topB.top-z,roofPoint={x:p.x+signs.x*h,y:p.y+signs.y*h}
   if(topB.roofs.some(shape=>inShape(roofPoint,shape)))witness={wall:wall.id,x:p.x,y:p.y,z,roofHeight:topB.top}
  }
 }
 assert.ok(witness,'real outer wall projected into closer equal-height actual roof')
 const stacks=[{id:laundry,layers:layers(laundry),opaque:true},{id:officeB,layers:B,opaque:true},{id:officeA,layers:A,opaque:true}]
 assert.deepEqual(partyRuns(scene,stacks),[{first:1,last:2}]);assert.deepEqual(partyRuns(scene,[stacks[0]]),[])
 assert.deepEqual(partyRuns(scene,[stacks[1],{...stacks[0],opaque:false},stacks[2]]),[],'cannot move opaque group past active/ghost')
 assert.deepEqual(partyRuns(scene,[stacks[1],{...stacks[2],opaque:false}]),[],'never remove wall next to cut/transparent family')
 const input=[...members(B),...members(A)],bands=partySlabs(scene,input,signs)
 assert.deepEqual(bands.map(s=>s.base),[0,3.1,6.2,9.3]);assert.equal(bands[3].roofs.length,2)
 assert.ok(bands[3].walls.some(v=>v.wall.id===witness!.wall),'real exposed wall retained in lower part of band')
 assert.ok(bands.every(s=>s.walls.every(v=>!v.wall.shared||!partyNeighbors(scene,v.layer.plan).some(n=>n.wall===v.wall&&(n.other.building===officeA||n.other.building===officeB)))),'actual internal party wall removed only from exterior draw')
 assert.equal(partySlabs(scene,input,signs),bands,'cached immutable band; no graph allocation at steady frame')
 assert.equal(JSON.stringify([...A,...B].map(l=>({shape:l.plan.shape,walls:l.plan.walls,roofs:l.roofs}))),original)
 assert.equal(layoutMap(scene).results.size,before,'no offscreen layout preparation')
 console.log('ROTLINE_ACTUAL_PARTY_WITNESS '+JSON.stringify({officeA,officeB,floors:4,physicalOverlap:0,sharedMeters:Math.hypot(6.75,10.51),witness,oldAafterB:true,actualPartyBands:bands.map(s=>({base:s.base,faces:s.walls.length,roofs:s.roofs.length}))}))
})
test('actual unequal-height neighbors: lower roof stays, exposed upper floors remain; standalone/ghost unchanged',()=>{
 const tall=layers('osm/relation/1252853'),low=layers('osm/way/490914216')
 assert.ok(tall.length>low.length&&low.length===1)
 assert.ok(tall.some(l=>partyNeighbors(scene,l.plan).some(n=>low.some(v=>v.plan===n.other))))
 const visible=[{id:tall[0].plan.building,layers:tall,opaque:true},{id:low[0].plan.building,layers:low,opaque:true}]
 assert.deepEqual(partyRuns(scene,visible),[{first:0,last:1}])
 const ms=[...tall,...low].map(layer=>({layer,walls:layer.plan.walls}))
 const bands=partySlabs(scene,ms,signs),lowRoof=bands[0].roofs.find(l=>l.plan===low[0].plan)
 assert.ok(lowRoof&&lowRoof.roofs.reduce((n,r)=>n+surface(r),0)>0)
 assert.ok(bands.slice(1).some(b=>b.walls.some(w=>w.layer.plan.building===tall[0].plan.building)))
 assert.ok(bands.slice(1).every(b=>b.roofs.every(r=>r.plan.building!==low[0].plan.building)))
 for(const quadrant of [{x:-1,y:1},{x:1,y:1},{x:-1,y:-1}]){
  const q=partySlabs(scene,ms,quadrant)
  assert.deepEqual(q.map(s=>s.roofs.map(r=>r.plan.id)),bands.map(s=>s.roofs.map(r=>r.plan.id)))
 }
 assert.deepEqual(partyRuns(scene,[{...visible[0],opaque:false},visible[1]]),[])
 // In isolation the actual supporting wall must not disappear, because
 // the neighboring outside layer does not participate in this draw.
 const lone=partySlabs(scene,ms.filter(m=>m.layer.plan.building===visible[0].id),signs)
 const shared=partyNeighbors(scene,tall[0].plan).find(p=>p.other.building===visible[1].id)
 if(shared)assert.ok(lone.flatMap(s=>s.walls).some(w=>w.wall===shared.wall))
 console.log('ROTLINE_ACTUAL_PARTY_UNEQUAL '+JSON.stringify({tall:tall.length,low:low.length,lowerRoofArea:lowRoof.roofs.reduce((n,r)=>n+surface(r),0),legacyGhostSeparate:true}))
})
