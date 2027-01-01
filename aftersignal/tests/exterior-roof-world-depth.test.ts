import test from 'node:test'
import assert from 'node:assert/strict'
import {actualRainWorld} from './large-rain-fixture.ts'
import {exteriorFamilies,exteriorLayer,type ExteriorLayer} from '../district-stack.ts'
import {projectionBounds} from '../district-cut.ts'
import {actorRoofProjection,boxRoofProjection,maskAt,worldRoofDepth} from '../district-roof-depth.ts'
import {largeRainArtBounds} from '../inventory/rain-art.ts'
import {inShape,type Shape} from '../worldgen/shape.ts'
const {scene,at,peer,chosen}=actualRainWorld(['owner','peer'])
const k=31,W=1280,H=720,angle=(sign:number)=>(x:number,y:number,h=0)=>[W/2+sign*k*(x-at.x+y-at.y),H/2+sign*k*((x-at.x)-(y-at.y))/2-h*k]
function actualLayers(sign:number){
 const project=angle(sign),families=exteriorFamilies(scene,scene.map.header.bounds)
 return families.filter(f=>['osm/way/1057614987','osm/way/243055679'].includes(f.id)).flatMap(f=>f.plans.map(p=>{
  const l=exteriorLayer(scene,f,p,0)
  return {...l,screen:projectionBounds(p.shape,project,l.top,l.base)}
 }))
}
const covered=(masks:ReturnType<ReturnType<typeof worldRoofDepth>['masksFor']>,x:number,y:number)=>masks.some(r=>maskAt(r,{x,y}))
test('actual user rain scene: peer feet and lower collector are behind real closer opaque roof, head and tarp remain visible',()=>{
 assert.ok(peer&&chosen)
 const project=angle(1),layers=actualLayers(1),depth=worldRoofDepth(layers,project,k)
 const [x,y]=project(peer.x,peer.y),peerMask=depth.masksFor(actorRoofProjection(x,y,k))
 assert.ok(covered(peerMask,x,y),'actual peer foot must not be painted across roof')
 assert.ok(!covered(peerMask,x,y-1.8*k),'actual head remains visible above roof edge')
 const [ownX,ownY]=project(at.x,at.y)
 assert.ok(!covered(depth.masksFor(actorRoofProjection(ownX,ownY,k)),ownX,ownY),'actual local hero not occluded in original pose')
 const shape=largeRainArtBounds,rain=boxRoofProjection(chosen.where,chosen.yaw,shape.halfLength,shape.halfWidth,shape.height,project),mask=depth.masksFor(rain)
 const cs=Math.cos(chosen.yaw),sn=Math.sin(chosen.yaw),points=[]
 for(const X of [-shape.halfLength,shape.halfLength])for(const Y of [-shape.halfWidth,shape.halfWidth]){
  const q={x:chosen.where.x+X*cs-Y*sn,y:chosen.where.y+X*sn+Y*cs}
  const [u,v]=project(q.x,q.y),[a,b]=project(q.x,q.y,Y>0?1.38:shape.height)
  points.push({bottom:covered(mask,u,v),top:covered(mask,a,b)})
 }
 assert.ok(points.some(p=>p.bottom&&!p.top),'actual rain post lower portion is occluded; retain visible tarp')
 assert.ok(points.every(p=>!p.top),'no visible tarp corner erased')
 // Physical positions/data remain unchanged; ordinary roof overlap is visual.
 assert.ok(layers.every(l=>!inShape(peer,l.plan.shape)&&!inShape(chosen.where,l.plan.shape)))
 const opposite=angle(-1),otherDepth=worldRoofDepth(actualLayers(-1),opposite,k),[u,v]=opposite(peer.x,peer.y)
 assert.equal(otherDepth.masksFor(actorRoofProjection(u,v,k)).length,0,'opposite camera peer has clear ordinary ground')
 assert.equal(otherDepth.masksFor(boxRoofProjection(chosen.where,chosen.yaw,shape.halfLength,shape.halfWidth,shape.height,opposite)).length,0)
 // A ghost or active/cutaway layer is not in the supplied opaque list.
 const ghost=worldRoofDepth([],project,k)
 assert.equal(ghost.masksFor(actorRoofProjection(x,y,k)).length,0)
 console.log('ROTLINE_ACTUAL_ROOF_WORLD_DEPTH '+JSON.stringify({at,peer,tank:chosen,peerMask:peerMask.length,postMasks:points,peerFoot:[x,y],oppositeMasks:0,ownFootVisible:true}))
})
test('roof mask respects actual ring holes, true foreground, lower/elevated roof and caches projected surfaces',()=>{
 // Explicit geometric unit fixture — not a surveyed OSM building.
 const native=actualLayers(1)[0],ring:Shape=[[[0,0],[10,0],[10,10],[0,10]],[[4,4],[4,6],[6,6],[6,4]]]
 const project=(x:number,y:number,h=0)=>[x+y,(x-y)/2-h]
 const layer:ExteriorLayer={...native,top:3.1,base:0,roofs:[ring],screen:projectionBounds(ring,project,3.1,0)}
 let projected=0
 const depth=worldRoofDepth([layer],(x,y,h)=>{projected++;return project(x,y,h)},1),[u,v]=project(5,5,3.1)
 const object={screen:{left:0,right:20,top:-10,bottom:10},frontDepth:-30,sample:{x:u,y:v}},masks=depth.masksFor(object)
 assert.equal(masks.length,1);assert.ok(!covered(masks,u,v),'courtyard hole remains visible')
 const [a,b]=project(2,2,3.1);assert.ok(covered(masks,a,b))
 const cold=projected
 for(let j=0;j<120;j++)depth.masksFor(object)
 assert.equal(projected,cold,'reuses one projected roof across a real crowd-sized number of body checks')
 assert.equal(depth.masksFor({...object,frontDepth:20}).length,0,'nearer real ground object not clipped')
 assert.equal(worldRoofDepth([{...layer,top:0,base:-3.1}],project,1).masksFor(object).length,0,'lower roof cannot cover current floor actor')
 assert.equal(depth.masksFor({...object,screen:{left:30,right:31,top:30,bottom:31}}).length,0)
})
