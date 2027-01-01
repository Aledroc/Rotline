import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {paintVehicle,paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds} from '../worldgen/road-prototypes.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_CARGO_BASELINE;assert.ok(base);const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=490,H=350,kinds=['van',...roadKinds],states=[undefined,12,40]
function draw(g,api,kind,args,x=W/2,y=H*.70,zoom=35,camera=0){if(kind==='van')api.paintVehicle(g,x,y,zoom,camera,args);else api.paintRoadVehicle(g,x,y,zoom,camera,kind,args)}
const current={paintVehicle,paintRoadVehicle}
function pixels(kind,api,camera,cargoOpen,cargoBlocked){const g=createCanvas(W,H).getContext('2d');draw(g,api,kind,{yaw:0,powered:false,condition:83,cargoOpen,cargoBlocked},W/2,H*.70,35,camera);return g.getImageData(0,0,W,H).data}
function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
let unchanged=0;const actual=[];for(const kind of kinds){let bestCam=0,best=0;const changed=[];for(const open of [false,true]){let bestOpen=0;for(let i=0;i<4;i++){const old=pixels(kind,original,i,open),now=pixels(kind,current,i,open);assert.equal(diff(old,now),0,kind+' exact healthy baseline');unchanged++;const moderate=pixels(kind,current,i,open,12),severe=pixels(kind,current,i,open,40),score=Math.min(diff(now,moderate),diff(now,severe),diff(moderate,severe));bestOpen=Math.max(bestOpen,score);if(!open&&score>best){best=score;bestCam=i}}
 assert.ok(bestOpen>3,kind+' native actual rear metal in '+(open?'open':'closed')+' state');changed.push(bestOpen)}actual.push({kind,camera:bestCam,changed})}
assert.equal(unchanged,96)
if(process.env.MAP_OUT){const CW=228,CH=142,sheet=createCanvas(6*CW,48+6*CH),g=sheet.getContext('2d');g.fillStyle='#414f48';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='18px sans-serif';g.fillText('ROTLINE / ASSET RENDER / rear sill: intact - 12% - 40%; not gameplay',20,25);g.font='12px sans-serif';for(const [index,row] of actual.entries()){const x=(index%2)*3*CW,y=44+Math.floor(index/2)*CH;for(const [i,block] of states.entries()){g.fillText(row.kind+' / '+(block??0)+'%',x+12+i*CW,y+13);draw(g,current,row.kind,{yaw:0,powered:false,condition:83,cargoBlocked:block},x+CW*.50+i*CW,y+CH*.78,15,row.camera)}}mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-cargo-dent-atlas.png'),sheet.toBuffer('image/png'))}
console.log('ROTLINE_NATIVE_CARGO '+JSON.stringify({unchanged,kinds:actual}));
