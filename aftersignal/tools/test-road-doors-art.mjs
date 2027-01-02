import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadDoors} from '../worldgen/road-door-geometry.ts'
import {roadKinds,roadPrototype} from '../worldgen/road-prototypes.ts'
import {roadWindowSlots} from '../worldgen/road-windows.ts'
import {defaultLook} from '../characters/catalog.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_ROAD_DOOR_BASELINE;assert.ok(base,'exact accepted current source');const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=490,H=350,actor={look:defaultLook,clothing:{coat:'wear_02',shirt:'wear_01',feet:'guard_12'}}
function draw(art,kind,yaw,extra={}){const c=createCanvas(W,H).getContext('2d');art(c,W/2,H*.70,35,0,kind,{yaw,powered:false,condition:83,...extra});return c.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const CW=244,CH=180,sheet=createCanvas(8*CW,35+roadKinds.length*CH),g=sheet.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE ACTUAL SIDE DOORS / renderer study, not gameplay',16,22)
let exact=0,all=0
for(const [row,kind] of roadKinds.entries()){
 const car=roadPrototype(kind),occupants=Object.fromEntries(car.seats.slice(0,kind==='sedan'?2:undefined).map((_,i)=>[i,actor])),broken={[roadWindowSlots(kind)[0]]:{condition:0,open:true,generation:2}},intact=Array.from({length:8},(_,i)=>draw(paintRoadVehicle,kind,i*Math.PI/4));for(let i=0;i<8;i++){const yaw=i*Math.PI/4;for(const state of [{},{condition:63,occupants,windows:broken,steer:-1},{cargoOpen:true,serviceOpen:true,wheelLooks:[1,0,2,0]}]){assert.equal(pixels(draw(original.paintRoadVehicle,kind,yaw,state),draw(paintRoadVehicle,kind,yaw,state)),0,kind+' original closed raster');exact++}}
 for(const [i,d] of roadDoors(kind).entries()){
  let visible=0,max=-1,which=0
  for(let n=0;n<8;n++){const yaw=n*Math.PI/4,near=d.side*(-Math.sin(yaw)-Math.cos(yaw))>.18;const diff=pixels(intact[n],draw(paintRoadVehicle,kind,yaw,{openDoors:[d.slot]}));if(near&&diff>75){visible++;if(diff>max){max=diff;which=n}}}
  assert.ok(visible>=2,kind+' actual door '+d.slot+' '+d.mode+' should be visibly opened near side, '+visible);all++;const x=i*CW,y=33+row*CH;g.fillStyle='#414f48';g.fillRect(x+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.font='13px sans-serif';g.fillText(`${kind} / ${d.slot} ${d.mode}`,x+8,y+18);paintRoadVehicle(g,x+CW/2,y+CH*.76,Math.min(31,83/car.bounds.halfLength),0,kind,{yaw:which*Math.PI/4,powered:false,condition:83,openDoors:[d.slot]})
  const xx=(i+4)*CW;g.fillStyle='#414f48';g.fillRect(xx+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.fillText('opposite / same leaf',xx+8,y+18);paintRoadVehicle(g,xx+CW/2,y+CH*.76,Math.min(31,83/car.bounds.halfLength),0,kind,{yaw:which*Math.PI/4+Math.PI,powered:false,condition:83,openDoors:[d.slot]})
 }
}
assert.equal(exact,264);assert.equal(all,33);if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-road-doors-atlas.png'),sheet.toBuffer('image/png'))};console.log('264/264 original closed (healthy, damaged seated/steer/glass, service/cargo/tyres) rasters exact, 33 true actual side panels visually move in native correct-side hinge/slide views.')
