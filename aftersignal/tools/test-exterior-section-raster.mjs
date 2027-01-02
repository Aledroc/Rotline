import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {drawDistrict} from '../district-view.ts'
import {drawDistrict as before} from '../district-view-baseline-section.ts'
import {occupiedVehicleReveal} from '../district-cut.ts'
import {vanBounds} from '../worldgen/vehicle-art.ts'
import {camera,lowSectionWorld,highSectionWorld,ids} from '../tests/exterior-foot-section-fixture.ts'
import {floraForView} from '../district-flora.ts'
import {around} from '../worldgen/spatial.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}};globalThis.document={createElement:()=>createCanvas(1280,720)}
function draw(api,w,scene,k,q,foot,occupied=false){
 const g=createCanvas(1280,720).getContext('2d'),p=w.players[ids[0]],xy=camera(p,k,q),vehicleOccluders=[],objects=[]
 g.fillStyle='#41504a';g.fillRect(0,0,1280,720)
 api(w,scene,ids[0],{c:g,xy,k,rad:Math.ceil((1280+720*2)/k/4)+3,queue:(p,f)=>objects.push([xy(p.x,p.y)[1],f]),box:()=>{},glow:()=>{},label:()=>{},vehicleOccluders,footObserver:foot?p:undefined,...(occupied?{occupiedVehicleReveal:()=>occupiedVehicleReveal(w.sites[1],w.sites[1].yaw??0,vanBounds.halfLength,vanBounds.halfWidth,vanBounds.height,xy,k)}:{})})
 // The actual outdoor district pass, before native dynamic objects; its
 // returned opaque mask is a second independent evidence, not a mock world.
 return {pixels:g.getImageData(0,0,1280,720).data,layers:vehicleOccluders}
}
function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const low=lowSectionWorld(),high=await highSectionWorld(),results=[]
for(const {world,scene,k} of [{...low,k:35},{...high,k:21}]){
 // Both modules share real incremental Flora cache (8 tiles / 2.5ms per
 // paint). Compare the same completed actual ground, never cold vs another
 // progressively filled frame. Native generation itself is unchanged.
 const rad=Math.ceil((1280+720*2)/k/4)+3,area=around(world.players[ids[0]],rad+19)
 let warmed=false;for(let i=0;i<32;i++)if(floraForView(scene,area,()=>0).complete){warmed=true;break}assert(warmed,'same actual completed bounded flora')
 const old=draw(before,world,scene,k,0,true),current=draw(drawDistrict,world,scene,k,0,true)
 const changed=diff(old.pixels,current.pixels),oldIds=new Set(old.layers.map(l=>l.plan.id)),added=current.layers.filter(l=>!oldIds.has(l.plan.id)).map(l=>l.plan.id)
 assert(changed>1000&&added.length>0,'actual old ghost becomes solid layer cut, not merely reordered art '+world.region)
 const noFoot=draw(drawDistrict,world,scene,k,0,false);assert.equal(diff(old.pixels,noFoot.pixels),0,'exact untouched legacy/no-foot district art')
 assert.deepEqual(noFoot.layers.map(l=>l.plan.id),old.layers.map(l=>l.plan.id))
 if(world===low.world){const oldOccupied=draw(before,world,scene,k,0,false,true),newOccupied=draw(drawDistrict,world,scene,k,0,true,true);assert.equal(diff(oldOccupied.pixels,newOccupied.pixels),0,'accepted own-cabin reveal path exact');assert.deepEqual(oldOccupied.layers.map(l=>l.plan.id),newOccupied.layers.map(l=>l.plan.id))}
 const oldOpp=draw(before,world,scene,k,2,true),newOpp=draw(drawDistrict,world,scene,k,2,true),opposite=diff(oldOpp.pixels,newOpp.pixels)
 results.push({region:world.region,changed,added:added.length,opposite,oldOpaque:old.layers.length,newOpaque:current.layers.length,legacyExact:true})
}
console.log('ROTLINE_Q13_ACTUAL_SECTION_RASTER '+JSON.stringify(results))
