import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {paintRoadVehicle as prior} from '../worldgen/vehicle-stretcher-baseline.ts'
import {defaultLook} from '../characters/catalog.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const W=490,H=350,patient={look:{...defaultLook,topColor:7},clothing:{coat:'wear_02',shirt:'wear_01',feet:'guard_12'}}
function draw(art,yaw,extra={},kind='ambulance'){const c=createCanvas(W,H).getContext('2d');art(c,W/2,H*.70,35,0,kind,{yaw,powered:false,condition:83,...extra});return c.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0,added=0;for(let i=0;i<a.length;i+=4){if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;if(!a[i+3]&&b[i+3])added++}return {n,added}}
let closed=0,openRear=0,occupiedRear=0,deadRear=0,hidden=0,other=0,added=0
for(let i=0;i<32;i++){const yaw=i*Math.PI/16,vx=Math.cos(yaw)-Math.sin(yaw),vy=-(Math.sin(yaw)+Math.cos(yaw)),rear=vx<-.27&&-vx>=Math.abs(vy)*.55
 for(const extra of [{},{condition:35},{occupants:{0:patient,1:patient,2:patient}},{windows:{'0-right':{condition:42,open:false,generation:1}}}]){const a=draw(prior,yaw,extra),b=draw(paintRoadVehicle,yaw,{...extra,stretcher:{occupied:true,patient}});assert.equal(pixels(a,b).n,0,'closed original native art exact '+i);closed++}
 const a=draw(prior,yaw,{cargoOpen:true}),b=draw(paintRoadVehicle,yaw,{cargoOpen:true}),c=draw(paintRoadVehicle,yaw,{cargoOpen:true,stretcher:{occupied:true,patient}}),d=draw(paintRoadVehicle,yaw,{cargoOpen:true,stretcher:{occupied:true}}),ab=pixels(a,b),bc=pixels(b,c),bd=pixels(b,d);added+=ab.added+bc.added+bd.added;assert.equal(ab.added+bc.added+bd.added,0,'medical berth stays within original native body')
 if(rear){if(ab.n>5)openRear++;if(bc.n>3)occupiedRear++;if(bd.n>3)deadRear++}else{assert.equal(ab.n+bc.n+bd.n,0,'no fake side/front/rear closed body '+i);hidden++}
 assert.equal(pixels(draw(prior,yaw,{cargoOpen:true},'boxtruck'),draw(paintRoadVehicle,yaw,{cargoOpen:true},'boxtruck')).n,0);other++
}
assert.ok(openRear>=6&&occupiedRear>=4&&deadRear>=4&&hidden>=12,JSON.stringify({openRear,occupiedRear,deadRear,hidden}));console.log('ROTLINE_REAL_STRETCHER_ART '+JSON.stringify({closed,openRear,occupiedRear,deadRear,hidden,other,added}))
