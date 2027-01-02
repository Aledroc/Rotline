import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {paintRoadVehicle as prior} from '../worldgen/vehicle-sedan-four-baseline.ts'
import {defaultLook} from '../characters/catalog.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const W=490,H=350,actor=i=>({look:{...defaultLook,topColor:i},clothing:{coat:'wear_02',shirt:'wear_01',feet:'guard_12'}}),front={0:actor(0),1:actor(3)}
function draw(art,yaw,extra={}){const c=createCanvas(W,H).getContext('2d');art(c,W/2,H*.70,35,0,'sedan',{yaw,powered:false,condition:83,...extra});return c.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
let exact=0;const sideProof={}
for(let i=0;i<16;i++){const yaw=i*Math.PI/8;for(const state of [{},{occupants:front},{condition:53,occupants:front,steer:1,windows:{'0-left':{condition:41,open:false,generation:1}}},{openDoors:[0]},{cargoOpen:true,wheelLooks:[2,0,1,0]}]){assert.equal(pixels(draw(prior,yaw,state),draw(paintRoadVehicle,yaw,state)),0,'legacy sedan raster '+i);exact++}}
for(const [seat,side,slot] of [[2,1,'1-left'],[3,-1,'1-right']]){
 let visible=0,hidden=0,opened=0,door=0,broken=0
 for(let i=0;i<16;i++){
  const yaw=i*Math.PI/8,vy=-(Math.sin(yaw)+Math.cos(yaw)),near=side*vy>.18,base=draw(paintRoadVehicle,yaw),occupied=draw(paintRoadVehicle,yaw,{occupants:{[seat]:actor(seat+4)}}),n=pixels(base,occupied)
  if(near){assert.ok(n>8,'actual rear occupant on visible pane');visible++}else{assert.equal(n,0,'no far rear occupant over opaque car');hidden++}
  const a=draw(paintRoadVehicle,yaw,{windows:{[slot]:{condition:100,open:true,generation:1}}}),b=draw(paintRoadVehicle,yaw,{windows:{[slot]:{condition:0,open:true,generation:1}}}),c=draw(paintRoadVehicle,yaw,{windows:{[slot]:{condition:43,open:false,generation:1}}})
  if(near&&pixels(base,a)>5)opened++;if(near&&pixels(a,b)>2&&pixels(b,c)>5)broken++
  if(near&&pixels(base,draw(paintRoadVehicle,yaw,{openDoors:[seat]}))>75)door++
 }
 assert.ok(visible>=5&&hidden>=5&&opened>=5&&broken>=5&&door>=5);sideProof[slot]={visible,hidden,opened,broken,door}
}
console.log('ROTLINE_REAL_SEDAN_ART '+JSON.stringify({legacyExact:exact,sideProof}))
