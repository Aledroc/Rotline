import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {paintVehicle,paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds} from '../worldgen/road-prototypes.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_HEADLIGHT_BASELINE;assert.ok(base);const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=490,H=350,off={on:false,left:100,right:100,lit:0,generation:0},both={on:true,left:100,right:100,lit:3,generation:1},leftBroken={on:true,left:0,right:100,lit:2,generation:2},rightBroken={on:true,left:100,right:0,lit:1,generation:2}
function draw(art,args,kind){const c=createCanvas(W,H).getContext('2d');if(kind)art(c,W/2,H*.70,35,0,kind,args);else art(c,W/2,H*.70,35,0,args);return c.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
let legacy=0,explicit=0,best=-1,view=0
for(let i=0;i<8;i++){const yaw=i*Math.PI/4;for(const powered of [false,true])for(const variant of [{},{frontBody:62,wheelLooks:[2,0,1,0]},{hoodOpen:true,cargoOpen:true}]){
 const args={yaw,powered,...variant},a=draw(original.paintVehicle,args);assert.equal(pixels(a,draw(paintVehicle,args)),0);legacy++
 assert.equal(pixels(a,draw(paintVehicle,{...args,powered:!powered,headlights:powered?both:off})),0);explicit++
 }
 const a=draw(paintVehicle,{yaw,powered:false,headlights:both}),b=draw(paintVehicle,{yaw,powered:true,headlights:leftBroken}),c=draw(paintVehicle,{yaw,powered:true,headlights:rightBroken}),score=Math.min(pixels(a,b),pixels(a,c),pixels(b,c));if(score>best){best=score;view=i}
}
assert.equal(legacy,48);assert.equal(explicit,48);assert.ok(best>4,'both actual independently visible in native front view')
let roads=0;for(const kind of roadKinds)for(let i=0;i<8;i++)for(const lights of [off,both,leftBroken,rightBroken]){const args={yaw:i*Math.PI/4,powered:false,condition:83,headlights:lights};assert.equal(pixels(draw(original.paintRoadVehicle,args,kind),draw(paintRoadVehicle,args,kind)),0);roads++}
assert.equal(roads,352)
if(process.env.MAP_OUT){const c=createCanvas(980,390),g=c.getContext('2d');g.fillStyle='#414f48';g.fillRect(0,0,980,390);g.fillStyle='#e7d8b8';g.font='19px sans-serif';g.fillText('ROTLINE / ORIGINAL VAN / native visual verification, not gameplay',20,27);for(const [i,state] of [off,both,leftBroken,rightBroken].entries()){g.fillText(['OFF','BOTH','LEFT BROKEN','RIGHT BROKEN'][i],i*245+20,62);paintVehicle(g,i*245+122,245,30,0,{yaw:view*Math.PI/4,powered:true,headlights:state})}mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-van-headlights-atlas.png'),c.toBuffer('image/png'))}
console.log('96/96 original van omitted and equivalent independent explicit intact native rasters exact, distinct broken sides visible; 352/352 existing road lamp rasters unchanged.')
