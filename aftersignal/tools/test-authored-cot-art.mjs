import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {paintPerson} from '../characters/rig.ts'
import {defaultLook} from '../characters/catalog.ts'
import {bedSpecs,bedPoint} from '../inventory/bedding-shape.ts'
import {paintBedSleeper,paintBlanket} from '../inventory/bedding-art.ts'
globalThis.Path2D=Path2D
// Exact accepted portable routine before extraction, including its original
// blanket layering. Compare actual raster bytes across camera, styles and yaw.
function old(c,v,xy,look,gear,time){
 const p=(x,y,z=0)=>{const q=bedPoint(v,x,y);return xy(q.x,q.y,z)}
 const {l,h}=bedSpecs[v.bedding.kind],head=p(-l*.84,0,h+.09),foot=p(l*.80,0,h+.075),dx=head[0]-foot[0],dy=head[1]-foot[1]
 const kit={...gear};delete kit.back;delete kit.waist
 c.save();c.translate(foot[0],foot[1]);c.rotate(Math.atan2(dx,-dy));paintPerson(c,0,0,Math.hypot(dx,dy),look,kit,{turn:0,time,step:0,walk:0,crouch:0});c.restore()
 if(v.bedding.blanket)paintBlanket(c,v,xy)
}
const contexts=[createCanvas(180,180).getContext('2d'),createCanvas(180,180).getContext('2d')]
let checks=0,pixels=0
for(const kind of Object.keys(bedSpecs))for(let camera=0;camera<4;camera++)for(let turn=0;turn<8;turn++)for(const blanket of [false,true]){
 const a=camera*Math.PI/2,cs=Math.cos(a),sn=Math.sin(a),k=26
 const xy=(x,y,h=0)=>[90+k*(x*(cs+sn)+y*(cs-sn)),90+k*(x*(cs-sn)-y*(cs+sn))/2-h*k]
 const v={x:0,y:0,level:0,bedding:{kind,yaw:turn*Math.PI/4,blanket,pillow:true}},look={...defaultLook,build:turn%3,hair:turn%4},gear={coat:'wear_07',shirt:'wear_03',pants:'wear_11',feet:'guard_10',back:'carry_01',waist:'carry_03'}
 for(const [i,fn] of [old,paintBedSleeper].entries()){const c=contexts[i];c.clearRect(0,0,180,180);fn(c,v,xy,look,gear,turn*.1)}
 const [before,after]=contexts.map(c=>c.getImageData(0,0,180,180).data);assert.deepEqual(Buffer.from(before),Buffer.from(after),kind+'/'+camera+'/'+turn+'/'+blanket)
 checks++;pixels+=180*180
}
console.log('ROTLINE_PORTABLE_COT_RGBA '+JSON.stringify({checks,pixels,exact:true}))
