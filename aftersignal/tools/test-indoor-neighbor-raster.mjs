import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {drawDistrict} from '../district-view.ts'
import {drawDistrict as before} from '../district-view-baseline-indoor.ts'
import {clipOutsideOccupiedFloor} from '../district-cut.ts'
import {wallMotionFixture,ids} from '../tests/wall-motion-fixture.ts'
import {camera} from '../tests/exterior-foot-section-fixture.ts'
import {floraForView} from '../district-flora.ts'
import {around} from '../worldgen/spatial.ts'
import {inRing,distance2,xy as pointOf} from '../worldgen/shape.ts'
import {planAt,isOpen} from '../worldgen/scene.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}};globalThis.document={createElement:()=>createCanvas(1280,720)}
const {world,scene,route}=wallMotionFixture(),p=world.players[ids[0]],k=35,W=1280,H=720,rad=Math.ceil((W+H*2)/k/4)+3
const draw=(api,q)=>{const xy=camera(p,k,q),g=createCanvas(W,H).getContext('2d'),objects=[],occluders=[]
 api(world,scene,ids[0],{c:g,xy,k,rad,queue:(p,f)=>objects.push([xy(p.x,p.y)[1],f]),box:()=>{},glow:()=>{},label:()=>{},vehicleOccluders:occluders})
 objects.sort((a,b)=>a[0]-b[0]).forEach(o=>o[1]());return {rgba:g.getImageData(0,0,W,H).data,masks:occluders.map(l=>l.plan.id)}
}
function warm(){let ready=false;for(let i=0;i<32;i++)if(floraForView(scene,around(p,rad+19),()=>0).complete){ready=true;break}assert(ready)}
function compare(q,home){
 const old=draw(before,q),next=draw(drawDistrict,q),xy=camera(p,k,q),rings=home?.shape.map(r=>r.map(([x,y])=>xy(x,y,0)))??[]
 let changed=0,inside=0,edge=0,outside=0
 const segments=rings.flatMap(r=>r.map((v,i)=>[pointOf(v),pointOf(r[(i+1)%r.length])]))
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=(y*W+x)*4;if(old.rgba[i]===next.rgba[i]&&old.rgba[i+1]===next.rgba[i+1]&&old.rgba[i+2]===next.rgba[i+2]&&old.rgba[i+3]===next.rgba[i+3])continue
  changed++;let point={x:x+.5,y:y+.5};if(rings.filter(r=>inRing(point,r)).length%2)inside++;else if(segments.some(([a,b])=>distance2(point,a,b)<=1.5**2))edge++;else outside++
 }
 assert.equal(outside,0,'no alteration outside actual occupied floor and its AA edge');assert.deepEqual(next.masks,old.masks,'existing exterior depth/vehicle masks exact');return {quarter:q,changed,inside,edge,outside,masks:old.masks.length}
}
Object.assign(p,route.inside);assert.equal(planAt(scene,p),route.plan);warm()
const closed=[0,1,2,3].map(q=>compare(q,route.plan))
assert(closed.some(x=>x.quarter===1&&x.inside>300),'actual prior rotated native ghost over active floor');assert(closed.some(x=>x.changed===0),'true nonintersecting camera unaffected')
const oldDoor=world.geo.changes[route.door.id];world.geo.changes[route.door.id]={...oldDoor,open:true};assert(isOpen(world,route.door));const opened=compare(1,route.plan);assert(opened.inside>300)
if(oldDoor)world.geo.changes[route.door.id]=oldDoor;else delete world.geo.changes[route.door.id]
Object.assign(p,route.start);assert(!planAt(scene,p));warm();const exterior=[0,1,2,3].map(q=>compare(q,undefined));assert(exterior.every(v=>v.changed===0))
 // Native Canvas even-odd edge/inner courtyard clip: no new occlusion
 // in the actual hole, ordinary outer silhouette fully covered.
const c=createCanvas(90,90).getContext('2d');const shape=[[[10,10],[80,10],[80,80],[10,80]],[[28,28],[62,28],[62,62],[28,62]]]
c.save();clipOutsideOccupiedFloor(c,shape,(x,y)=>[x,y]);c.fillStyle='#ff0000';c.fillRect(0,0,90,90);c.restore();
const alpha=(x,y)=>c.getImageData(x,y,1,1).data[3]
assert.equal(alpha(45,45),255);assert.equal(alpha(19,19),0);assert.equal(alpha(5,5),255);assert.equal(alpha(70,70),0)
console.log('ROTLINE_Q13_INDOOR_RASTER '+JSON.stringify({plan:route.plan.id,door:route.door.id,closed,opened,exterior,holes:4}))
