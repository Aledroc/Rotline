import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {makeAmbientLight} from '../worldgen/daylight.ts'
import {traceHeadlight} from '../worldgen/road-headlight-art.ts'
import {flashlightFixture} from '../tests/flashlight-fixture.ts'
import {around} from '../worldgen/spatial.ts'
import {blocking} from '../worldgen/scene.ts'
// Actual previous source provided by CI git show, no reimplemented baseline.
const filename=process.env.ROTLINE_LIGHT_BASELINE;assert.ok(filename);const old=await import(pathToFileURL(filename).href)
const priorHeadlight=await import(pathToFileURL(process.env.ROTLINE_HEADLIGHT_BASELINE).href)
globalThis.document={createElement:()=>createCanvas(300,150)}
const {w,scene,origin,yaw}=flashlightFixture(['p','q']),walls=scene.walls.query(around(origin,24)).filter(s=>s.level===0&&blocking(w,s,'hand',scene)),projection=p=>[180+(p.x-origin.x)*10+(p.y-origin.y)*10,145+(p.x-origin.x)*5-(p.y-origin.y)*5]
let count=0,pixels=0
for(const strength of [.25,.7,1])for(const turn of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
 const before=priorHeadlight.traceHeadlight({...origin,height:.6},yaw+turn,strength,walls),after=traceHeadlight({...origin,height:.6},yaw+turn,strength,walls);assert.deepEqual(after,before)
 const a={origin:projection(before.origin),ends:before.ends.map(projection),far:projection(before.far),strength},b={origin:projection(after.origin),ends:after.ends.map(projection),far:projection(after.far),strength}
 for(const mode of [0,1,2,3]){
  const draw=(make,beam)=>{const c=createCanvas(360,270).getContext('2d');c.fillStyle='#49645a';c.fillRect(0,0,360,270);c.fillStyle='#aa9574';c.fillRect(120,50,100,170);make()(c,w.t,0,mode===1?{x:180,y:135,radius:70}:undefined,mode===2?{clip:g=>{g.beginPath();g.rect(90,60,130,110);g.clip()}}:undefined,mode===0?[]:[beam]);return c.getImageData(0,0,360,270).data}
  assert.deepEqual(draw(old.makeAmbientLight,a),draw(makeAmbientLight,b));count++;pixels+=360*270
 }
}
console.log('ROTLINE_FLASHLIGHT_LEGACY_RASTER '+JSON.stringify({headlightGeometry:12,legacyOffAndExistingLightRasters:count,pixels,exact:true}))
