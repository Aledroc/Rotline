import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {paintRoadVehicle as prior} from '../worldgen/vehicle-ambulance-baseline.ts'
import {defaultLook} from '../characters/catalog.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const W=490,H=350,actor=i=>({look:{...defaultLook,topColor:i},clothing:{coat:'wear_02',shirt:'wear_01',feet:'guard_12'}}),front={0:actor(0),1:actor(3)}
function draw(art,yaw,extra={},kind='ambulance'){const c=createCanvas(W,H).getContext('2d');art(c,W/2,H*.70,35,0,kind,{yaw,powered:false,condition:83,...extra});return c.getImageData(0,0,W,H).data}
function pixels(a,b){let n=0,added=0;for(let i=0;i<a.length;i+=4){if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;if(!a[i+3]&&b[i+3])added++}return {n,added}}
let exact=0,visible=0,fullVisible=0,hidden=0,side=0,added=0
for(let i=0;i<32;i++){
 const yaw=i*Math.PI/16,vx=Math.cos(yaw)-Math.sin(yaw),vy=-(Math.sin(yaw)+Math.cos(yaw)),frontal=vx>.27&&vx>=Math.abs(vy)*.8,rearward=vx<-.27&&-vx>=Math.abs(vy)*.8
 for(const state of [{},{occupants:front},{condition:53,occupants:front,steer:1,windows:{'0-right':{condition:41,open:false,generation:1}}},{openDoors:[1]},{cargoOpen:true,wheelLooks:[2,0,1,0]}]){assert.equal(pixels(draw(prior,yaw,state),draw(paintRoadVehicle,yaw,state)).n,0,'legacy ambulance raster '+i);exact++}
 const base=draw(paintRoadVehicle,yaw,{occupants:front}),withMiddle=draw(paintRoadVehicle,yaw,{occupants:{...front,2:actor(7)}}),full=pixels(base,withMiddle),alone=pixels(draw(paintRoadVehicle,yaw),draw(paintRoadVehicle,yaw,{occupants:{2:actor(7)}}));added+=full.added+alone.added;assert.equal(full.added+alone.added,0,'never draw outside old opaque body')
 if(frontal){if(full.n>2)fullVisible++;if(alone.n>2)visible++}else{assert.equal(full.n,0,'centre cannot paint over occupied near side or unseen rear '+i);if(rearward){assert.equal(alone.n,0,'no centre/medical rear silhouette '+i);hidden++}else if(alone.n>2)side++}
}
assert.ok(visible>=4&&fullVisible>=2&&hidden>=4&&side>=1,JSON.stringify({visible,fullVisible,hidden,side}));console.log('ROTLINE_REAL_AMBULANCE_ART '+JSON.stringify({legacyExact:exact,visible,fullVisible,hidden,side,added}))
