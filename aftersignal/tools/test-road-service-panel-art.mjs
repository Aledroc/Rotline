import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds,roadPrototype,roadServiceAccess} from '../worldgen/road-prototypes.ts'
globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_SERVICE_PANEL_BASELINE;assert.ok(base,'exact accepted source required');const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=490,H=350
function draw(art,kind,yaw,serviceOpen,condition=83){const c=createCanvas(W,H).getContext('2d');art(c,W/2,H*.70,35,0,kind,{yaw,powered:false,condition,serviceOpen});return c.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const CW=244,CH=180,sheet=createCanvas(8*CW,35+roadKinds.length*CH),g=sheet.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE ROAD SERVICE PANELS / native component render study, not gameplay',16,22)
let exact=0
for(const [row,kind] of roadKinds.entries()){
 let visible=0,hidden=0
 for(let i=0;i<8;i++){
  const yaw=i*Math.PI/4
  for(const cond of [100,61]){const a=draw(original.paintRoadVehicle,kind,yaw,false,cond),b=draw(paintRoadVehicle,kind,yaw,false,cond);assert.equal(pixels(a,b),0,kind+' original closed '+i+'/'+cond);exact++}
  const closed=draw(paintRoadVehicle,kind,yaw,false),opened=draw(paintRoadVehicle,kind,yaw,true),d=pixels(closed,opened);if(d>30)visible++;if(d===0)hidden++
  const x=i*CW,y=33+row*CH;g.fillStyle='#414f48';g.fillRect(x+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.font='13px sans-serif';g.fillText(`${kind} / ${i*45}°`,x+8,y+18);paintRoadVehicle(g,x+CW/2,y+CH*.76,Math.min(31,83/roadPrototype(kind).bounds.halfLength),0,kind,{yaw,powered:false,condition:83,serviceOpen:true})
 }
 assert.ok(visible>= (roadServiceAccess(kind)==='cab-side'?3:5),kind+' actual open must be visible from relevant camera directions '+visible)
 if(roadServiceAccess(kind)==='cab-side')assert.ok(hidden>=3,kind+' opposite cab-side panel must not paint through '+hidden)
 console.log('native road panel',kind,roadServiceAccess(kind),'visible views',visible,'identical hidden',hidden)
}
assert.equal(exact,176)
if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-road-service-panel-atlas.png'),sheet.toBuffer('image/png'))}
console.log('176/176 original closed native road rasters exact, actual native distinct service openings all 11 models.')
