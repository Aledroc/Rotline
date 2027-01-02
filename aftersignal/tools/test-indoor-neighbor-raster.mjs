import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {drawDistrict} from '../district-view.ts'
import {drawDistrict as before} from '../district-view-baseline-indoor.ts'
import {clipOccupiedFloor,protectOccupiedFloor} from '../district-cut.ts'
import {wallMotionFixture,ids} from '../tests/wall-motion-fixture.ts'
import {camera} from '../tests/exterior-foot-section-fixture.ts'
import {floraForView} from '../district-flora.ts'
import {around} from '../worldgen/spatial.ts'
import {inRing,distance2,xy as pointOf} from '../worldgen/shape.ts'
import {planAt,isOpen} from '../worldgen/scene.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}};globalThis.document={createElement:()=>createCanvas(1280,720)}
const {world,scene,route}=wallMotionFixture(),p=world.players[ids[0]],k=35,W=1280,H=720,rad=Math.ceil((W+H*2)/k/4)+3
const draw=(api,q)=>{const xy=camera(p,k,q),g=createCanvas(W,H).getContext('2d'),objects=[],occluders=[]
 g.fillStyle='#41504a';g.fillRect(0,0,W,H)
 api(world,scene,ids[0],{c:g,xy,k,rad,queue:(p,f)=>objects.push([xy(p.x,p.y)[1],f]),box:()=>{},glow:()=>{},label:()=>{},vehicleOccluders:occluders})
 objects.sort((a,b)=>a[0]-b[0]).forEach(o=>o[1]());return {rgba:g.getImageData(0,0,W,H).data,masks:occluders.map(l=>l.plan.id),canvas:g.canvas}
}
function warm(){let ready=false;for(let i=0;i<32;i++)if(floraForView(scene,around(p,rad+19),()=>0).complete){ready=true;break}assert(ready)}
function compare(q,home){
 const xy=camera(p,k,q),rings=home?.shape.map(r=>r.map(([x,y])=>xy(x,y,0)))??[]
 // Actual scene is lazily materialized by approach/fixture LOS. Both
 // module-specific native ground layers and actual facade receipts must
 // be fully warmed before comparing. Require independent same-build
 // invariance, not a weaker old/new assertion or guessed cache cause.
 draw(before,q);draw(drawDistrict,q)
 const a0=draw(before,q),b0=draw(drawDistrict,q),old=draw(before,q),next=draw(drawDistrict,q)
 const oldRepeat=Buffer.compare(Buffer.from(a0.rgba),Buffer.from(old.rgba)),newRepeat=Buffer.compare(Buffer.from(b0.rgba),Buffer.from(next.rgba))
 assert.equal(oldRepeat,0,'native baseline same-view raster invariant');assert.equal(newRepeat,0,'native candidate same-view raster invariant')
 let changed=0,inside=0,edge=0,outside=0
 const mask=createCanvas(W,H).getContext('2d')
 if(home){clipOccupiedFloor(mask,home.shape,xy);mask.fillStyle='white';mask.fillRect(0,0,W,H)}
 const alpha=mask.getImageData(0,0,W,H).data,points=rings.flat(),left=Math.min(...points.map(p=>p[0]))-2,right=Math.max(...points.map(p=>p[0]))+2,top=Math.min(...points.map(p=>p[1]))-2,bottom=Math.max(...points.map(p=>p[1]))+2
 const segments=rings.flatMap(r=>r.map((v,i)=>[pointOf(v),pointOf(r[(i+1)%r.length])]))
 let invalidClip=0
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=(y*W+x)*4,different=old.rgba[i]!==next.rgba[i]||old.rgba[i+1]!==next.rgba[i+1]||old.rgba[i+2]!==next.rgba[i+2]||old.rgba[i+3]!==next.rgba[i+3]
  if(!different&&alpha[i+3]===0&&(x<left||x>right||y<top||y>bottom))continue
  const point={x:x+.5,y:y+.5},insideShape=rings.filter(r=>inRing(point,r)).length%2,near=segments.some(([a,b])=>distance2(point,a,b)<=1.5**2)
  if(!near&&(insideShape?alpha[i+3]!==255:alpha[i+3]!==0))invalidClip++
  if(different){changed++;if(insideShape)inside++;else if(near)edge++;else outside++}
 }
 const metrics={quarter:q,home:home?.id,changed,inside,edge,outside,invalidClip,oldRepeat,newRepeat,masks:old.masks.length}
 console.log('ROTLINE_Q13_INDOOR_VIEW '+JSON.stringify(metrics))
 if((outside||invalidClip)&&process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});for(const [name,canvas] of [['old',old.canvas],['next',next.canvas],['clip',mask.canvas]])writeFileSync(join(process.env.MAP_OUT,'diagnostic-q13-indoor-'+q+'-'+name+'.png'),canvas.toBuffer('image/png'))}
 assert.equal(invalidClip,0,'actual native evenodd restore clip equals projected home geometry outside AA');assert.equal(outside,0,'no alteration outside actual occupied floor and its AA edge');assert.deepEqual(next.masks,old.masks,'existing exterior depth/vehicle masks exact');return metrics
}
Object.assign(p,route.inside);assert.equal(planAt(scene,p),route.plan);warm()
const closed=[0,1,2,3].map(q=>compare(q,route.plan))
assert(closed.some(x=>x.quarter===1&&x.inside>300),'actual prior rotated native ghost over active floor');assert(closed.some(x=>x.changed===0),'true nonintersecting camera unaffected')
const oldDoor=world.geo.changes[route.door.id];world.geo.changes[route.door.id]={...oldDoor,open:true};assert(isOpen(world,route.door));const opened=compare(1,route.plan);assert(opened.inside>300)
if(oldDoor)world.geo.changes[route.door.id]=oldDoor;else delete world.geo.changes[route.door.id]
Object.assign(p,route.start);assert(!planAt(scene,p));warm();const exterior=[0,1,2,3].map(q=>compare(q,undefined));assert(exterior.every(v=>v.changed===0))
 // Native Canvas even-odd floor restore preserves the actual inner
 // courtyard hole; ordinary occupied floor is included.
const c=createCanvas(90,90).getContext('2d');const shape=[[[10,10],[80,10],[80,80],[10,80]],[[28,28],[62,28],[62,62],[28,62]]]
c.save();clipOccupiedFloor(c,shape,(x,y)=>[x,y]);c.fillStyle='#ff0000';c.fillRect(0,0,90,90);c.restore();
const alpha=(x,y)=>c.getImageData(x,y,1,1).data[3]
assert.equal(alpha(45,45),0);assert.equal(alpha(19,19),255);assert.equal(alpha(5,5),0);assert.equal(alpha(70,70),255)
// Same old alpha outside, exact previous pixels even if a future native
// ground were translucent, actual hole still gets original late overlay.
const g=createCanvas(90,90).getContext('2d');g.fillStyle='rgba(40,120,190,.6)';g.fillRect(0,0,90,90)
const prior=Array.from(g.getImageData(19,19,1,1).data),paint=()=>{g.fillStyle='rgba(200,20,45,.28)';g.fillRect(0,0,90,90)}
protectOccupiedFloor(g,shape,(x,y)=>[x,y],{left:10,right:80,top:10,bottom:80},paint)
const pixel=(x,y)=>Array.from(g.getImageData(x,y,1,1).data)
assert.deepEqual(pixel(19,19),prior);assert.deepEqual(pixel(45,45),pixel(5,5));assert.notDeepEqual(pixel(45,45),prior)
console.log('ROTLINE_Q13_INDOOR_RASTER '+JSON.stringify({plan:route.plan.id,door:route.door.id,closed,opened,exterior,holes:4}))
