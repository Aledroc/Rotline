import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {figure,paintPerson} from '../characters/rig.ts'
import {defaultLook,outfit} from '../characters/catalog.ts'
import {paintVehicle,paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds} from '../worldgen/road-prototypes.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_BELT_BASELINE;assert.ok(base,'exact accepted source required');const old=await import(pathToFileURL(join(base,'characters/rig.ts')).href),oldArt=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href),cur={paintVehicle,paintRoadVehicle}
const look={...defaultLook,topColor:3},gear=outfit(look);let exactPoses=0,newPoses=0
for(let turn=0;turn<8;turn++)for(const type of [undefined,'driver','passenger']){const p={turn,time:0,walk:0,step:0,crouch:0,vehicleSeat:type};assert.deepEqual(figure(look,gear,p),old.figure(look,gear,p));exactPoses++;const marked=figure(look,gear,{...p,vehicleBelt:1}),expected=!!type&&Math.cos(turn*Math.PI/4)>-.1;assert.equal(marked.some(v=>v.id==='seatBelt'),expected);if(!expected)assert.deepEqual(marked,figure(look,gear,p));else newPoses++}
const driver={look,clothing:gear},other={look:{...defaultLook,topColor:8},clothing:outfit({...defaultLook,topColor:8})},occupants={0:driver,1:other},secured={0:{...driver,belt:1},1:other},W=480,H=324
function draw(art,kind,camera,people){const c=createCanvas(W,H).getContext('2d'),v={yaw:0,powered:true,condition:83,frontBody:100,occupants:people};if(kind==='van')art.paintVehicle(c,W/2,H*.70,39,camera,v);else art.paintRoadVehicle(c,W/2,H*.70,39,camera,kind,v);return c.getImageData(0,0,W,H).data}
function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
let exact=0,visible=0;for(const kind of ['van',...roadKinds]){let seen=0;for(let camera=0;camera<4;camera++){const prev=draw(oldArt,kind,camera,occupants),next=draw(cur,kind,camera,occupants),newBelt=draw(cur,kind,camera,secured);assert.equal(diff(prev,next),0,kind+' old actual cabin '+camera);exact++;seen+=Number(diff(next,newBelt)>0)}assert.ok(seen>0,kind+' actual belt must appear in at least one glazed view');visible+=seen}
assert.equal(exact,48);assert.equal(exactPoses,24)
const c=createCanvas(520,260),g=c.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,c.width,c.height);g.fillStyle='#e7d8b8';g.font='bold 14px sans-serif';g.fillText('Native restraint layer / driver and passenger · component renderer',12,22)
for(let i=0;i<4;i++){const pos={turn:0,time:0,step:0,walk:0,crouch:0,vehicleSeat:i<2?'driver':'passenger',vehicleBelt:i%2?i<2?1:-1:undefined};g.fillStyle='#414f48';g.fillRect(i*128+4,35,122,210);g.fillStyle='#e7d8b8';g.font='11px sans-serif';g.fillText(i%2?'Secured':'Unsecured',i*128+13,52);paintPerson(g,i*128+63,225,164,i<2?driver.look:other.look,i<2?driver.clothing:other.clothing,pos)}
if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-seatbelt-component.png'),c.toBuffer('image/png'))}
console.log('ROTLINE_NATIVE_BELT '+JSON.stringify({exactPriorCabinRasters:exact,exactPriorPoses:exactPoses,newSeatedGeometryPoses:newPoses,visibleGlazedViews:visible,all12Models:true}))
