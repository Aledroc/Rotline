import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {drawDistrict} from '../district-view.ts'
import {drawDistrict as before} from '../district-view-baseline-wall.ts'
import {wallCutEase,clipIntermediateWall} from '../district-wall-ease.ts'
import {wallMotionFixture,ids} from '../tests/wall-motion-fixture.ts'
import {camera} from '../tests/exterior-foot-section-fixture.ts'
import {floraForView} from '../district-flora.ts'
import {around} from '../worldgen/spatial.ts'
import {inRing,distance2,xy as pointOf} from '../worldgen/shape.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}};globalThis.document={createElement:()=>createCanvas(1280,720)}
const {world,scene,route}=wallMotionFixture(),p=world.players[ids[0]],k=35,rad=Math.ceil((1280+720*2)/k/4)+3
Object.assign(p,route.inside);let ready=false;for(let i=0;i<32;i++)if(floraForView(scene,around(p,rad+19),()=>0).complete){ready=true;break}assert(ready)
const xy=camera(p,k,0)
function draw(api,state,now){const g=createCanvas(1280,720).getContext('2d'),objects=[];g.fillStyle='#41504a';g.fillRect(0,0,1280,720)
 api(world,scene,ids[0],{c:g,xy,k,rad,queue:(p,f)=>objects.push([xy(p.x,p.y)[1],f]),box:()=>{},glow:()=>{},label:()=>{},wallTransition:state?{state,quarter:0,now,witness:true}:undefined})
 objects.sort((a,b)=>a[0]-b[0]).forEach(o=>o[1]());return g.getImageData(0,0,1280,720).data
}
function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const old=draw(before),state=wallCutEase();state.frame(undefined,0,0);draw(drawDistrict,state,10);performance.clearMarks('rotline.wallCutMotion');const mid=draw(drawDistrict,state,85),actualMarks=performance.getEntriesByName('rotline.wallCutMotion').map(e=>e.detail);assert(actualMarks.some(x=>x.target===.43&&Math.abs(x.height-1.765)<1e-8));assert(diff(old,mid)>100,'actual intermediate native wall differs from old instant final');const final=draw(drawDistrict,state,160);assert.equal(diff(old,final),0,'exact original settled district + actual wall/furniture raster');assert(!state.active())
// Closed real native door support: raster mask cannot paint a decoration
// outside the actual intermediate face, even when its old height is larger.
const g=createCanvas(1280,720).getContext('2d'),d=route.door,h=1.765,project=(p,h=0)=>xy(p.x,p.y,h),poly=[project(d.a,0),project(d.b,0),project(d.b,h),project(d.a,h)];clipIntermediateWall(g,d.a,d.b,h,project);g.fillStyle='#d9c995';g.fillRect(0,0,1280,720);g.restore();const bytes=g.getImageData(0,0,1280,720).data;let pixels=0,outside=0
for(let y=0;y<720;y++)for(let x=0;x<1280;x++){if(!bytes[(y*1280+x)*4+3])continue;pixels++;const q={x:x+.5,y:y+.5};if(!inRing(q,poly)&&poly.every((v,i)=>distance2(q,pointOf(v),pointOf(poly[(i+1)%poly.length]))>1.5**2))outside++}assert(pixels>100&&outside===0)
console.log('ROTLINE_Q13_WALL_RASTER '+JSON.stringify({plan:route.plan.id,actualIntermediate:actualMarks.filter(x=>x.target===.43).length,changed:diff(old,mid),settledExact:diff(old,final),actualClippedDoorPixels:pixels,outside}))
