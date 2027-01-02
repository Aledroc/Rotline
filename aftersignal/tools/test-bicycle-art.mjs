import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {figure,paintPerson,heldCratePoint,pivot} from '../characters/rig.ts'
import {paintBicycle} from '../worldgen/bicycle-art.ts'
import {defaultLook,outfit} from '../characters/catalog.ts'
globalThis.Path2D=Path2D
const look=defaultLook,kit=outfit(look),dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);let views=0,maxHand=0,maxPedal=0
for(let turn=0;turn<8;turn++)for(const phase of [0,.25,.5,.75]){
 const pose={turn,time:1,step:phase,walk:0,crouch:0,bike:true},parts=figure(look,kit,pose),hands=parts.filter(p=>p.id==='hand'||p.id==='glove'),feet=parts.filter(p=>p.id==='sole');assert.equal(hands.length,2);assert.equal(feet.length,2)
 const positions=a=>a.map(v=>[v.x-pivot.x,v.y-pivot.y]);for(const j of [1,-1]){
  const bar=heldCratePoint(turn,.52,j*.28,1.06),pedal=heldCratePoint(turn,.04+j*Math.cos(phase*2*Math.PI)*.17,j*.16,.34+j*Math.sin(phase*2*Math.PI)*.14),hand=Math.min(...positions(hands).map(p=>dist(p,bar))),foot=Math.min(...positions(feet).map(p=>dist(p,pedal)));maxHand=Math.max(maxHand,hand);maxPedal=Math.max(maxPedal,foot);assert.ok(hand<.002&&foot<.002)
 }
 const c=createCanvas(256,256).getContext('2d');paintBicycle(c,128,194,132,turn,phase);paintPerson(c,128,194,132,look,kit,pose);const pixels=c.getImageData(0,0,256,256).data;let count=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])count++;assert.ok(count>400);views++
}
console.log('ROTLINE_BICYCLE_ART '+JSON.stringify({views,maxHand,maxPedal,nativeRGBA:true,actualNativeRig:true}))
