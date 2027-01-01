import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {paintVehicle,paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds,roadPrototype} from '../worldgen/road-prototypes.ts'
globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_SPARE_BASELINE;assert.ok(base,'exact accepted wheel hardware source required');const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=490,H=350,normal=[0,0,0,0],oldModes=[[0,0,0,0],[1,2,0,1],[0,0,2,0]],kinds=['van',...roadKinds],now={paintVehicle,paintRoadVehicle}
function paint(art,c,x,y,zoom,kind,yaw,looks,mode=0){const v={yaw,powered:false,condition:83,frontBody:83,wheelLooks:looks,...(mode===1?{steer:-1,serviceOpen:true,hoodOpen:true}:mode===2?{steer:1,cargoOpen:true}:{})};if(kind==='van')art.paintVehicle(c,x,y,zoom,0,v);else art.paintRoadVehicle(c,x,y,zoom,0,kind,v)}
function draw(art,kind,yaw,looks=normal,mode=0){const c=createCanvas(W,H).getContext('2d');paint(art,c,W/2,H*.70,35,kind,yaw,looks,mode);return c.getImageData(0,0,W,H).data}
function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
let old=0,supported=0
const CW=242,CH=180,sheet=createCanvas(8*CW,35+kinds.length*CH),g=sheet.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE ACTUAL PREPARED OR FITTED JACK / wheel mounted, not gameplay screenshot',16,22)
for(const [row,kind] of kinds.entries()){
 for(let n=0;n<8;n++)for(const [mode,looks] of oldModes.entries()){const yaw=n*Math.PI/4;assert.equal(diff(draw(original,kind,yaw,looks,mode),draw(now,kind,yaw,looks,mode)),0,kind+' exact previous 0/1/2');old++}
 for(let slot=0;slot<4;slot++){
  let best=-1,yaw=0;for(let n=0;n<8;n++){const q=n*Math.PI/4,a=normal.slice(),y=normal.slice();a[slot]=5;y[slot]=0;const score=diff(draw(now,kind,q,a),draw(now,kind,q,y));if(score>best){best=score;yaw=q}}
  assert.ok(best>10,kind+' actual intact support visible '+slot)
  for(const band of [3,4]){const look=normal.slice();look[slot]=band;assert.equal(diff(draw(original,kind,yaw,look),draw(now,kind,yaw,look)),0,kind+' exact old stripped jack '+slot+'/'+band);old++}
  for(const band of [0,1,2]){const before=normal.slice(),after=normal.slice();before[slot]=band;after[slot]=band+5;assert.ok(diff(draw(now,kind,yaw,before),draw(now,kind,yaw,after))>10,kind+' supported actual wheel '+slot+'/'+band);supported++}
  for(const [n,stage] of [5,7].entries()){const looks=normal.slice();looks[slot]=stage;const x=(slot*2+n)*CW,y=33+row*CH;g.fillStyle='#414f48';g.fillRect(x+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.font='13px sans-serif';g.fillText(kind+' / '+['FL','FR','RL','RR'][slot]+' '+(n?'FLAT + JACK':'MOUNTED + JACK'),x+8,y+18);paint(now,g,x+CW/2,y+CH*.76,Math.min(31,83/(kind==='van'?2.38:roadPrototype(kind).bounds.halfLength)),kind,yaw,looks)}
 }
}
assert.equal(old,384);assert.equal(supported,144);if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-spare-supported-wheel-atlas.png'),sheet.toBuffer('image/png'))}
console.log('384/384 exact prior native 0–4 wheel rasters, 144 native mounted-wheel supported stages all12 ×4 corners ×3 actual condition bands.')
