import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {paintVehicle,paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds} from '../worldgen/road-prototypes.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_WAGON_BASELINE;assert.ok(base);const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const W=490,H=350,now={paintVehicle,paintRoadVehicle}
function render(api,kind,yaw,open,folded=false){const canvas=createCanvas(W,H),g=canvas.getContext('2d'),args={yaw,powered:false,condition:83,cargoOpen:open,...(folded?{rearFolded:true}:{})};if(kind==='van')api.paintVehicle(g,W/2,H*.70,35,0,args);else api.paintRoadVehicle(g,W/2,H*.70,35,0,kind,args);return {canvas,data:g.getImageData(0,0,W,H).data}}
function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
let closed=0,other=0,nonrear=0,visible=0,best=0,bestYaw=0
for(let d=0;d<32;d++){const yaw=d*Math.PI/16,old=render(original,'wagon',yaw,false).data;for(const fold of [false,true]){assert.equal(diff(old,render(now,'wagon',yaw,false,fold).data),0,'closed wagon exact '+d);closed++}
 const BEFORE=render(original,'wagon',yaw,true).data,A=render(now,'wagon',yaw,true).data,B=render(now,'wagon',yaw,true,true).data,score=diff(A,B),vx=Math.cos(yaw)-Math.sin(yaw),vy=-(Math.sin(yaw)+Math.cos(yaw))
 if(!(vx<-.27&&-vx>=Math.abs(vy)*.55)){assert.equal(diff(BEFORE,A),0);assert.equal(score,0);nonrear++}
 if(score>3){visible++;if(score>best){best=score;bestYaw=yaw}}
}
for(const kind of ['van',...roadKinds.filter(k=>k!=='wagon')])for(let d=0;d<4;d++)for(const open of [false,true]){const yaw=d*Math.PI/2;assert.equal(diff(render(original,kind,yaw,open).data,render(now,kind,yaw,open).data),0,kind+' exact unaffected art');other++}
assert.ok(visible>=2,'actual rear aperture must show different physical seat surfaces');assert.equal(closed,64);assert.equal(other,88)
if(process.env.MAP_OUT){const c=createCanvas(W*2,H+40),g=c.getContext('2d');g.fillStyle='#414f48';g.fillRect(0,0,c.width,c.height);g.fillStyle='#e7d8b8';g.font='17px sans-serif';g.fillText('Native asset / upright seats',16,26);g.fillText('Native asset / folded seats (not gameplay)',W+16,26);g.drawImage(render(now,'wagon',bestYaw,true).canvas,0,40);g.drawImage(render(now,'wagon',bestYaw,true,true).canvas,W,40);mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'wagon-open-native-raster.png'),c.toBuffer('image/png'))}
console.log('ROTLINE_WAGON_ART '+JSON.stringify({closed,other,nonrear,visible,best,bestYaw}))
