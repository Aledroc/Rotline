import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds,roadPrototype} from '../worldgen/road-prototypes.ts'
globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_ROAD_WHEEL_BASELINE;assert.ok(base,'exact accepted source required');const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=490,H=350,normal=[0,0,0,0]
function draw(art,kind,yaw,looks=normal,extra={}){const c=createCanvas(W,H).getContext('2d');art(c,W/2,H*.70,35,0,kind,{yaw,powered:false,condition:83,wheelLooks:looks,...extra});return c.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const CW=244,CH=180,sheet=createCanvas(8*CW,35+roadKinds.length*CH),g=sheet.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE ACTUAL MOUNTED TYRE BANDS / render study, not gameplay',16,22)
let exact=0
for(const [row,kind] of roadKinds.entries()){
 for(let i=0;i<8;i++){const yaw=i*Math.PI/4;for(const extra of [{},{serviceOpen:true,steer:-1},{cargoOpen:true,steer:1}]){assert.equal(pixels(draw(original.paintRoadVehicle,kind,yaw,normal,extra),draw(paintRoadVehicle,kind,yaw,normal,extra)),0,kind+' original healthy '+i+JSON.stringify(extra));exact++}}
 for(let slot=0;slot<4;slot++){
  const flat=normal.slice(),worn=normal.slice();flat[slot]=2;worn[slot]=1
  const left=slot===0||slot===2,yaw=(left?5:1)*Math.PI/4,empty=draw(paintRoadVehicle,kind,yaw),a=draw(paintRoadVehicle,kind,yaw,flat),b=draw(paintRoadVehicle,kind,yaw,worn)
  assert.ok(pixels(empty,a)>25&&pixels(empty,b)>15&&pixels(a,b)>25,kind+' actual distinct tyre bands slot '+slot)
  const other=normal.slice();other[(slot+2)%4]=2;assert.ok(pixels(a,draw(paintRoadVehicle,kind,yaw,other))>25,kind+' exact axle appearance differs')
  for(const [n,looks] of [worn,flat].entries()){const x=(slot*2+n)*CW,y=33+row*CH;g.fillStyle='#414f48';g.fillRect(x+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.font='13px sans-serif';g.fillText(`${kind} / ${['FL','FR','RL','RR'][slot]} ${n?'FLAT':'WORN'}`,x+8,y+18);paintRoadVehicle(g,x+CW/2,y+CH*.76,Math.min(31,83/roadPrototype(kind).bounds.halfLength),0,kind,{yaw,powered:false,condition:83,wheelLooks:looks,steer:slot<2?-1:0})}
 }
 console.log('native tyre',kind,'all four exact slot close views differ')
}
assert.equal(exact,264)
if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-road-wheel-atlas.png'),sheet.toBuffer('image/png'))}
console.log('264/264 exact historical healthy road rasters (closed, service panel & steering, cargo & steering), all11 actual wheel kinds ×4 positions ×2 wear bands.')
