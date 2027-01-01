import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds,roadServiceAccess,roadPrototype} from '../worldgen/road-prototypes.ts'
globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_ROAD_OIL_BASELINE;assert.ok(base,'exact accepted source required');const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=490,H=350
function draw(art,kind,yaw,serviceOpen,oilFilterFault=false){const c=createCanvas(W,H).getContext('2d');art(c,W/2,H*.70,35,0,kind,{yaw,powered:false,condition:83,serviceOpen,radiatorFault:true,oilFilterFault});return c.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const CW=244,CH=180,sheet=createCanvas(8*CW,35+roadKinds.length*CH),g=sheet.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE ACTUAL OIL FILTER IN SERVICE BAY / renderer study, not gameplay',16,22)
let exact=0
for(const [row,kind] of roadKinds.entries()){
 let changed=0,damaged=0
 for(let i=0;i<8;i++){const yaw=i*Math.PI/4;assert.equal(pixels(draw(original.paintRoadVehicle,kind,yaw,false),draw(paintRoadVehicle,kind,yaw,false,true)),0,kind+' original closed even when radiator faulty');exact++
  const old=draw(original.paintRoadVehicle,kind,yaw,true),healthy=draw(paintRoadVehicle,kind,yaw,true),fault=draw(paintRoadVehicle,kind,yaw,true,true);if(pixels(old,healthy)>5)changed++;if(pixels(healthy,fault)>5)damaged++
  if(roadServiceAccess(kind)==='cab-side'){assert.equal(pixels(old,healthy),0,'authentic side hatch kept, no imaginary oil filter exposed');assert.equal(pixels(healthy,fault),0)}
  const x=i*CW,y=33+row*CH;g.fillStyle='#414f48';g.fillRect(x+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.font='13px sans-serif';g.fillText(`${kind} / ${i*45}°`,x+8,y+18);paintRoadVehicle(g,x+CW/2,y+CH*.76,Math.min(31,83/roadPrototype(kind).bounds.halfLength),0,kind,{yaw,powered:false,condition:83,serviceOpen:true,radiatorFault:true,oilFilterFault:true})
 }
 if(roadServiceAccess(kind)==='nose')assert.ok(changed>=3&&damaged>=2,kind+' actual native oil filter present/fault in relevant service views '+changed+'/'+damaged)
 console.log('native oil filter',kind,roadServiceAccess(kind),'new visible',changed,'fault visible',damaged)
}
assert.equal(exact,88);if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-road-oil-filter-atlas.png'),sheet.toBuffer('image/png'))}
console.log('88/88 original closed road raster exact even with fault, nine native actual bonnet oil filter geometry/condition, two genuine side hatch bodies unchanged.')
