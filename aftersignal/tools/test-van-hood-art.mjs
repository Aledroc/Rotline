import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {paintVehicle,vanBounds} from '../worldgen/vehicle-art.ts'
globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_HOOD_BASELINE;assert.ok(base,'exact accepted source required');const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=440,H=300
function draw(art,camera,yaw,hoodOpen,frontBody=100){const c=createCanvas(W,H).getContext('2d');art(c,W/2,H*.70,35,camera,{yaw,powered:false,frontBody,hoodOpen});return c.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const CW=240,CH=182,canvas=createCanvas(8*CW,48+2*CH),g=canvas.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,canvas.width,canvas.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE ORIGINAL VAN / real bonnet geometry render study, not gameplay',16,22)
let exact=0,visible=0
for(let i=0;i<8;i++){
 const yaw=i*Math.PI/4
 for(const condition of [100,81,62]){const a=draw(original.paintVehicle,0,yaw,false,condition),b=draw(paintVehicle,0,yaw,false,condition);assert.equal(pixels(a,b),0,'original closed '+i+'/'+condition);exact++}
 const n=draw(paintVehicle,0,yaw,false),o=draw(paintVehicle,0,yaw,true),d=pixels(n,o);if(d>50)visible++
 for(let r=0;r<2;r++){const x=i*CW,y=33+r*CH;g.fillStyle=r?'#46554c':'#414f48';g.fillRect(x+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.font='13px sans-serif';g.fillText(`${i*45}° / ${r?'OPEN':'CLOSED'}`,x+8,y+18);paintVehicle(g,x+CW/2,y+CH*.75,30,0,{yaw,powered:false,frontBody:100,hoodOpen:!!r})}
 console.log('native bonnet view',i,'changed pixels',d)
}
assert.equal(exact,24);assert.ok(visible>=4,'actual revealed native bonnet/engine geometry seen in relevant views');assert.deepEqual(vanBounds,original.vanBounds)
if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'van-hood-native-atlas.png'),canvas.toBuffer('image/png'))}
console.log('24/24 original closed native raster exact, original footprint unchanged, actual open bonnet component views.')
