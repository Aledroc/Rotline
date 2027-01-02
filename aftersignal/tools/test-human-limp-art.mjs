import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {figure,paintPerson,legLimpMask,nativeGripTargets} from '../characters/rig.ts'
import {figure as oldFigure,paintPerson as oldPaint} from '../characters/rig-baseline-limp.ts'
import {defaultLook,outfit} from '../characters/catalog.ts'
import {humanLimpFixture} from '../tests/human-limp-fixture.ts'
globalThis.Path2D=Path2D
const {world,fixture,seconds,trauma,recovery,initialHp}=humanLimpFixture()
const body=Array.from({length:12},()=>({trauma:0}))
for(const i of [6,8,10]){body[i].trauma=44.999;assert.equal(legLimpMask(body),0);body[i].trauma=45;assert.equal(legLimpMask(body),1);body[i].trauma=0}
for(const i of [7,9,11]){body[i].trauma=45;assert.equal(legLimpMask(body),2);body[6].trauma=45;assert.equal(legLimpMask(body),3);body[i].trauma=body[6].trauma=0}
body[2].trauma=100;assert.equal(legLimpMask(body),0)
const looks=[defaultLook,{...defaultLook,build:2,footwear:1}],W=192,H=192
function raster(api,look,gear,pose){const c=createCanvas(W,H).getContext('2d');api(c,96,164,132,look,gear,pose);return c.getImageData(0,0,W,H).data}
function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
let healthy=0,unchanged=0,changed=0,maxPixels=0
for(const look of looks){const gear=outfit(look);for(let turn=0;turn<8;turn++){
 let left=0,right=0,both=0
 for(const step of [0,.25,.5,.75]){
  const pose={turn,time:1.13,step,walk:1,crouch:0},old=oldFigure(look,gear,pose),art=figure(look,gear,pose),base=raster(oldPaint,look,gear,pose)
  assert.deepEqual(art,old);assert.equal(diff(base,raster(paintPerson,look,gear,pose)),0);healthy++
  const ends=art.flatMap((v,i)=>v.id==='sole'?[i+1]:[]);assert.equal(ends.length,2)
  const far=Math.sin(turn*Math.PI/4)<0?-1:1
  for(const mask of [1,2,3]){
   const injured={...pose,limp:mask},layers=figure(look,gear,injured)
   assert.deepEqual(layers.map(p=>p.id),art.map(p=>p.id));assert.deepEqual(layers.slice(ends[1]),art.slice(ends[1]),'exact upper body/hand/props')
   if(mask!==3){if((mask===1)===(far===1))assert.deepEqual(layers.slice(ends[0],ends[1]),art.slice(ends[0],ends[1]),'other healthy near leg exact')
    else assert.deepEqual(layers.slice(0,ends[0]),art.slice(0,ends[0]),'other healthy far leg exact')}
   const n=diff(base,raster(paintPerson,look,gear,injured));if(n){changed++;maxPixels=Math.max(maxPixels,n);if(mask===1)left++;else if(mask===2)right++;else both++}
   const anchors=nativeGripTargets(look,gear,injured);assert(anchors.legs.every(p=>p.every(Number.isFinite)))
  }
 }
 assert(left>=2&&right>=2&&both>=2,'actual visible asymmetric gait in each native heading')
 const pose={turn,time:1.13,step:.63,walk:1,crouch:0}
 for(const inactive of [{walk:0},{walk:0,down:true},{walk:1,down:true},{crouch:.12},{crouch:1},{vehicleSeat:'driver'},{vehicleSeat:'passenger'},{action:1},{push:.4},{swing:.4}]){const a={...pose,...inactive},b={...a,limp:3};assert.deepEqual(figure(look,gear,b),oldFigure(look,gear,a));unchanged++}
}}
console.log('ROTLINE_Q13_LIMP_FOCUS '+JSON.stringify({plan:fixture.plan,actualPriorTrauma:trauma,recovery,seconds,initialHp,healthyExact:healthy,unchanged,changed,maxPixels,actualThreshold:true,twoSides:true,upperExact:true}))
