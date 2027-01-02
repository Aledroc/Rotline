import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds} from '../worldgen/road-prototypes.ts'
import {roadWindowSlots} from '../worldgen/road-windows.ts'
import {roadRearGlassSlots} from '../worldgen/road-rear-glass.ts'
import {roadDoors} from '../worldgen/road-door-geometry.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const original=await import('../worldgen/vehicle-art-baseline-stock.ts'),W=490,H=350,zoom=35
function draw(art,kind,n,condition,extra={}){const c=createCanvas(W,H).getContext('2d');art(c,W/2,H*.70,zoom,0,kind,{yaw:n*Math.PI/4,powered:false,condition,...extra});return c.getImageData(0,0,W,H).data}
function diff(a,b){let changed=0,alpha=0;for(let i=0;i<a.length;i+=4){if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])changed++;if(a[i+3]!==b[i+3])alpha++}return {changed,alpha}}
let exact=0,views=0,maxAlpha=0;const actual=[]
for(const kind of roadKinds){let least=Infinity,max=0;const glass={condition:0,generation:0},ruinedParts={wheelLooks:[2,2,2,2],windows:Object.fromEntries(roadWindowSlots(kind).map(k=>[k,{...glass,open:true}])),frontGlass:glass,rearGlass:Object.fromEntries(roadRearGlassSlots(kind).map(k=>[k,glass])),headlights:{on:false,left:0,right:0,lit:0,generation:0}}
 for(let n=0;n<8;n++){
  // Existing healthy, severe, mud and independent broken/glass/door art
  // must be pixel-exact to the accepted original renderer with no scorch.
  for(const [condition,extra] of [[100,{}],[35,{}],[35,{bodyMudBand:2,...ruinedParts}],[60,{openDoors:[roadDoors(kind)[0].slot],serviceOpen:false,wheelLooks:[0,1,0,0]}]]){assert.equal(diff(draw(original.paintRoadVehicle,kind,n,condition,extra),draw(paintRoadVehicle,kind,n,condition,extra)).changed,0,kind+' original exact '+n);exact++}
  const a=draw(paintRoadVehicle,kind,n,0,ruinedParts),b=draw(paintRoadVehicle,kind,n,0,{...ruinedParts,burned:true}),d=diff(a,b);assert.equal(d.alpha,0,kind+' same exact alpha/silhouette '+n);assert.ok(d.changed>=50,kind+' readable charred original body '+n+' '+JSON.stringify(d));least=Math.min(least,d.changed);max=Math.max(max,d.changed);maxAlpha=Math.max(maxAlpha,d.alpha);views++
 }actual.push({kind,least,max})
}
assert.equal(exact,352);assert.equal(views,88);console.log('ROTLINE_ROAD_STOCK_RASTER '+JSON.stringify({exact,views,maxAlpha,actual}))
