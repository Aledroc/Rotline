import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds,roadPrototype} from '../worldgen/road-prototypes.ts'
import {roadWindowSlots,roadWindowArtKey} from '../worldgen/road-windows.ts'
import {defaultLook} from '../characters/catalog.ts'
globalThis.Path2D=Path2D
globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_ROAD_WINDOWS_BASELINE;assert.ok(base,'exact accepted source required');const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=490,H=350,actor={look:defaultLook,clothing:{coat:'wear_02',shirt:'wear_01',feet:'guard_12'}}
function draw(art,kind,yaw,windows,occupied=false){const c=createCanvas(W,H).getContext('2d');const occupants=occupied?Object.fromEntries(roadPrototype(kind).seats.slice(0,kind==='sedan'?2:undefined).map((_,i)=>[i,actor])):undefined;art(c,W/2,H*.70,35,0,kind,{yaw,powered:false,condition:83,windows,occupants});return c.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const CW=244,CH=180,sheet=createCanvas(8*CW,35+roadKinds.length*CH),g=sheet.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE ACTUAL PASSENGER GLASS / renderer study, not gameplay',16,22)
let exact=0,all=0
for(const [row,kind] of roadKinds.entries()){
 const intact=Array.from({length:8},(_,i)=>draw(paintRoadVehicle,kind,i*Math.PI/4));for(let i=0;i<8;i++){const yaw=i*Math.PI/4;assert.equal(pixels(draw(original.paintRoadVehicle,kind,yaw),intact[i]),0,kind+' original healthy');assert.equal(pixels(draw(original.paintRoadVehicle,kind,yaw,undefined,true),draw(paintRoadVehicle,kind,yaw,undefined,true)),0,kind+' original intact occupants');exact+=2}
 for(const [i,slot] of roadWindowSlots(kind).entries()){const opened={[slot]:{condition:100,open:true,generation:1}},broken={[slot]:{condition:0,open:true,generation:1}},cracked={[slot]:{condition:44,open:false,generation:1}};let visible=0,unchanged=0,max=-1,which=0
  for(let n=0;n<8;n++){const d=pixels(intact[n],draw(paintRoadVehicle,kind,n*Math.PI/4,opened));if(d>5)visible++;else if(d===0)unchanged++;if(d>max){max=d;which=n}}
  assert.ok(visible>=2&&unchanged>=2,kind+' '+slot+' only actual side '+visible+'/'+unchanged);const yaw=which*Math.PI/4;const a=draw(paintRoadVehicle,kind,yaw,opened),b=draw(paintRoadVehicle,kind,yaw,broken),c=draw(paintRoadVehicle,kind,yaw,cracked);assert.ok(pixels(a,b)>2&&pixels(b,c)>5,kind+' '+slot+' distinct opening/shards/cracks');assert.equal(roadWindowArtKey(kind,{[slot]:{condition:100,open:false,generation:2}}),'');all++
  const x=i*CW,y=33+row*CH;g.fillStyle='#414f48';g.fillRect(x+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.font='13px sans-serif';g.fillText(`${kind} / ${slot}`,x+8,y+18);paintRoadVehicle(g,x+CW/2,y+CH*.76,Math.min(31,83/roadPrototype(kind).bounds.halfLength),0,kind,{yaw,powered:false,condition:83,windows:broken})
 }
}
assert.equal(exact,176);assert.equal(all,40);if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-road-glass-atlas.png'),sheet.toBuffer('image/png'))};console.log('176/176 original intact/occupied road rasters exact, 40 actual passenger panes independently visible in correct side views with distinct closed/cracked/open/broken native art.')
