import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {paintRoadVehicle,paintVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds,roadPrototype} from '../worldgen/road-prototypes.ts'
import {roadHeadlightLook,roadHeadlightArtKey,roadLampSides} from '../worldgen/road-headlights.ts'
import {roadWindowSlots} from '../worldgen/road-windows.ts'
import {defaultLook} from '../characters/catalog.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_HEADLIGHT_BASELINE;assert.ok(base,'exact accepted source required');const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const actor={look:defaultLook,clothing:{coat:'wear_02',shirt:'wear_01',feet:'guard_12'}};const W=490,H=350,off={on:false,left:100,right:100,lit:0,generation:0},both={on:true,left:100,right:100,lit:3,generation:1},leftBroken={on:true,left:0,right:100,lit:2,generation:2},rightBroken={on:true,left:100,right:0,lit:1,generation:2}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
function draw(art,kind,yaw,powered,headlights,mode=0){const c=createCanvas(W,H).getContext('2d'),occupants=mode===1?Object.fromEntries(roadPrototype(kind).seats.slice(0,kind==='sedan'?2:undefined).map((_,i)=>[i,actor])):undefined;const variant=mode===2?{cargoOpen:true,steer:1,condition:49,wheelLooks:[2,0,1,0],frontGlass:{condition:45,generation:1},windows:{[roadWindowSlots(kind)[0]]:{condition:44,open:false,generation:1}}}:{};art(c,W/2,H*.70,35,0,kind,{yaw,powered,condition:83,occupants,headlights,...variant});return c.getImageData(0,0,W,H).data}
const CW=244,CH=180,sheet=createCanvas(4*CW,35+roadKinds.length*CH),g=sheet.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE ACTUAL HEADLIGHTS / renderer study, not gameplay',16,22)
let exact=0,all=0
for(const [row,kind] of roadKinds.entries()){
 let maxLeft=0,maxRight=0,best=-1,view=0
 for(let n=0;n<8;n++){const yaw=n*Math.PI/4;for(let mode=0;mode<3;mode++)for(const [oldPower,nextPower,state] of [[false,true,off],[true,false,both]]){assert.equal(pixels(draw(original.paintRoadVehicle,kind,yaw,oldPower,undefined,mode),draw(paintRoadVehicle,kind,yaw,nextPower,state,mode)),0,kind+' original native lens style '+n+'/'+mode+'/'+oldPower);exact++}const a=draw(paintRoadVehicle,kind,yaw,false,both),b=draw(paintRoadVehicle,kind,yaw,false,leftBroken),c=draw(paintRoadVehicle,kind,yaw,false,rightBroken),d=pixels(a,b),e=pixels(a,c);maxLeft=Math.max(maxLeft,d);maxRight=Math.max(maxRight,e);if(Math.min(d,e)>best){best=Math.min(d,e);view=n}}
 assert.ok(maxLeft>4&&maxRight>4&&best>2,kind+' actual separately visible left/right lamps '+maxLeft+'/'+maxRight);all+=2;const yaw=view*Math.PI/4;assert.ok(pixels(draw(paintRoadVehicle,kind,yaw,false,leftBroken),draw(paintRoadVehicle,kind,yaw,false,rightBroken))>4);assert.equal(roadHeadlightLook(leftBroken,'left'),4);assert.equal(roadHeadlightLook(leftBroken,'right'),2)
 for(const [i,state] of [off,both,leftBroken,rightBroken].entries()){const x=i*CW,y=33+row*CH;g.fillStyle='#414f48';g.fillRect(x+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.font='13px sans-serif';g.fillText(kind+' / '+['off','both on','left broken','right broken'][i],x+8,y+18);paintRoadVehicle(g,x+CW/2,y+CH*.76,Math.min(31,83/roadPrototype(kind).bounds.halfLength),0,kind,{yaw,powered:false,condition:83,headlights:state})}
}
assert.equal(exact,528);assert.equal(all,22);let vanExact=0;for(let i=0;i<8;i++)for(const powered of [false,true])for(const variant of [{},{frontBody:62,wheelLooks:[2,0,1,0]},{hoodOpen:true,cargoOpen:true}]){const args={yaw:i*Math.PI/4,powered,...variant},a=createCanvas(W,H).getContext('2d'),b=createCanvas(W,H).getContext('2d');original.paintVehicle(a,W/2,H*.70,35,0,args);paintVehicle(b,W/2,H*.70,35,0,args);assert.equal(pixels(a.getImageData(0,0,W,H).data,b.getImageData(0,0,W,H).data),0,'original van visual untouched');vanExact++}assert.equal(vanExact,48);console.log('48/48 original campaign van native intact/damaged/hood/cargo on/off rasters exact, no actual independent van claim.');if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-road-headlights-atlas.png'),sheet.toBuffer('image/png'))};console.log('528/528 original off/on native lens rasters exact, actual explicit lamp switch independent of engine, 22 actual left/right lamps independently visible.')
