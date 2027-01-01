import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {figure,paintPerson} from '../characters/rig.ts'
import {defaultLook,outfit} from '../characters/catalog.ts'
import {paintVehicle,paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds,roadPrototype} from '../worldgen/road-prototypes.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_SEAT_BASELINE;assert.ok(base,'exact accepted source required')
const old=await import(pathToFileURL(join(base,'characters/rig.ts')).href),oldArt=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
let exact=0
for(let turn=0;turn<8;turn++)for(let build=0;build<3;build++)for(const extra of [{},{walk:1,step:.35,time:.7},{crouch:1,step:.5,walk:.6},{hold:'ranged_01',aim:1},{hold:'ranged_03'},{hold:'melee_01',swing:.8},{hold:'power_05'},{push:1},{down:true,walk:1},{activity:'parts',time:1},{sick:true,hurt:[0,1,2,6]}]){
 const look={...defaultLook,build},gear=outfit(look),p={turn,time:0,walk:0,step:0,crouch:0,...extra};assert.deepEqual(figure(look,gear,p),old.figure(look,gear,p));exact++
}
assert.equal(exact,264);console.log('264/264 exact historical nonvehicle rig pose geometry (idle/walk/crouch/hold/aim/swing/push/crawl/work/injuries)')
const kinds=['van',...roadKinds],driver={look:{...defaultLook,topColor:0},clothing:outfit({...defaultLook,topColor:0})},passenger={look:{...defaultLook,topColor:8,hair:4},clothing:outfit({...defaultLook,topColor:8,hair:4})},occupants={0:driver,1:passenger},current={paintVehicle,paintRoadVehicle},W=480,H=324
function paint(art,g,kind,x,y,zoom,cam,yaw,occupants,steer=0){const v={powered:true,yaw,condition:83,frontBody:100,occupants,steer};if(kind==='van')art.paintVehicle(g,x,y,zoom,cam,v);else art.paintRoadVehicle(g,x,y,zoom,cam,kind,v)}
function draw(art,kind,cam,yaw,occupants,steer=0){const g=createCanvas(W,H).getContext('2d');paint(art,g,kind,W/2,H*.70,39,cam,yaw,occupants,steer);return g.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const cellW=276,cellH=173,sheet=createCanvas(cellW*4,50+cellH*3+190),c=sheet.getContext('2d');c.fillStyle='#283638';c.fillRect(0,0,sheet.width,sheet.height);c.fillStyle='#e7d8b8';c.font='bold 15px sans-serif';c.fillText('ROTLINE / NATIVE SEATED RIG & 12 CABINS / component renderer, not gameplay',16,23)
let neutral=0
for(const [i,kind] of kinds.entries()){
 let visible=0,changed=0,maxPixels=0
 for(const yaw of [0,Math.PI/4])for(let camera=0;camera<4;camera++){
  const oldEmpty=draw(oldArt,kind,camera,yaw),empty=draw(current,kind,camera,yaw),previous=draw(oldArt,kind,camera,yaw,occupants),seated=draw(current,kind,camera,yaw,occupants)
  assert.equal(pixels(oldEmpty,empty),0,`${kind} original empty car camera ${camera}`);neutral++
  const seen=pixels(empty,seated),diff=pixels(previous,seated);if(seen>10)visible++;if(diff>10)changed++;maxPixels=Math.max(maxPixels,seen)
 }
 assert.ok(visible>=4&&changed>=4,`${kind}: native actual glazing must show changed seated occupants ${visible}/${changed}`)
 const x=(i%4)*cellW,y=35+Math.floor(i/4)*cellH;c.fillStyle='#414f48';c.fillRect(x+3,y+3,cellW-6,cellH-6);c.font='bold 13px sans-serif';c.fillStyle='#e7d8b8';c.fillText(kind,x+9,y+19)
 const z=kind==='van'?28:Math.min(28,85/roadPrototype(kind).bounds.halfLength);paint(current,c,kind,x+cellW/2,y+cellH*.77,z,0,0,occupants,-1)
 console.log('native cabin',kind,'visible/changed views',visible,changed,'max occupied pixels',maxPixels)
}
assert.equal(neutral,96)
const y0=50+cellH*3;c.fillStyle='#e7d8b8';c.font='bold 13px sans-serif';c.fillText('Original native paths with actual bent knees and hand grips (enlarged pose study)',16,y0+16)
for(let i=0;i<8;i++){const x=65+i*135;c.fillStyle='#414f48';c.fillRect(x-58,y0+26,116,158);c.fillStyle='#e7d8b8';c.font='12px sans-serif';c.fillText('Heading '+i,x-30,y0+41);paintPerson(c,x-21,y0+169,112,driver.look,{...driver.clothing,back:''},{turn:i,time:0,step:0,walk:0,crouch:0,vehicleSeat:'driver',vehicleSteer:-1});paintPerson(c,x+25,y0+169,112,passenger.look,{...passenger.clothing,back:''},{turn:i,time:0,step:0,walk:0,crouch:0,vehicleSeat:'passenger'})}
if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-seated-cabins.png'),sheet.toBuffer('image/png'))}
console.log('96/96 native original empty vehicle raster exact, all 12 actual model window/seat combinations rendered; 264/264 old nonvehicle poses exact.')
