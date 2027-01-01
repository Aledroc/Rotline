import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {paintVehicle,paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds,roadPrototype} from '../worldgen/road-prototypes.ts'
globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_HARDWARE_BASELINE;assert.ok(base,'exact prior native art source required');const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=490,H=350,normal=[0,0,0,0],oldModes=[[0,0,0,0],[1,2,0,1],[0,0,2,0]],kinds=['van',...roadKinds]
function paint(art,ctx,x,y,zoom,kind,yaw,looks,mode=0){const v={yaw,powered:false,condition:83,frontBody:83,wheelLooks:looks,...(mode===1?{steer:-1,serviceOpen:true,hoodOpen:true}:mode===2?{steer:1,cargoOpen:true}:{})};if(kind==='van')art.paintVehicle(ctx,x,y,zoom,0,v);else art.paintRoadVehicle(ctx,x,y,zoom,0,kind,v)}
const now={paintVehicle,paintRoadVehicle}
function draw(art,kind,yaw,looks=normal,mode=0){const c=createCanvas(W,H).getContext('2d');paint(art,c,W/2,H*.70,35,kind,yaw,looks,mode);return c.getImageData(0,0,W,H).data}
function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const CW=242,CH=180,sheet=createCanvas(8*CW,35+kinds.length*CH),g=sheet.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE ACTUAL MOUNTED JACK / exposed hub and bare rim / render study, not gameplay',16,22)
let exact=0,stages=0
for(const [row,kind] of kinds.entries()){
 for(let i=0;i<8;i++){const yaw=i*Math.PI/4;for(const [mode,looks] of oldModes.entries()){assert.equal(diff(draw(original,kind,yaw,looks,mode),draw(now,kind,yaw,looks,mode)),0,kind+' old actual tyre state '+i+'/'+mode);exact++}}
 for(let slot=0;slot<4;slot++){
  const missing=normal.slice(),bare=normal.slice();missing[slot]=3;bare[slot]=4
  let best=-1,yaw=0;for(let i=0;i<8;i++){const angle=i*Math.PI/4,a=draw(now,kind,angle,missing),b=draw(now,kind,angle,bare),score=Math.min(diff(a,b),diff(a,draw(now,kind,angle)));if(score>best){best=score;yaw=angle}}
  assert.ok(best>15,kind+' actual native missing and bare rim distinct '+slot+' '+best);const other=normal.slice();other[(slot+2)%4]=3;assert.ok(diff(draw(now,kind,yaw,missing),draw(now,kind,yaw,other))>15,kind+' actual different axle');stages+=2
  for(const [n,looks] of [missing,bare].entries()){const x=(slot*2+n)*CW,y=33+row*CH;g.fillStyle='#414f48';g.fillRect(x+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.font='13px sans-serif';g.fillText(kind+' / '+['FL','FR','RL','RR'][slot]+' '+(n?'BARE RIM':'HUB + JACK'),x+8,y+18);paint(now,g,x+CW/2,y+CH*.76,Math.min(31,83/(kind==='van'?2.38:roadPrototype(kind).bounds.halfLength)),kind,yaw,looks)}
 }
}
assert.equal(exact,288);assert.equal(stages,96);if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-wheel-hardware-atlas.png'),sheet.toBuffer('image/png'))}
console.log('288/288 exact old native tyre rasters, 96 native actual hub/bare rim states all12 ×4 corners, real axle and exposed physical jack.')
