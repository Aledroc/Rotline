import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {drawDistrict} from '../district-view.ts'
import {drawDistrict as before} from '../district-view-baseline-window.ts'
import {windowPeekFixture,cameraSigns,ids} from '../tests/window-peek-fixture.ts'
import {camera} from '../tests/exterior-foot-section-fixture.ts'
import {floraForView} from '../district-flora.ts'
import {around} from '../worldgen/spatial.ts'
import {inRing,distance2,xy as pt} from '../worldgen/shape.ts'
import {change} from '../worldgen/scene.ts'
import {windowPaneRing,projectedWindowArea,makeWindowPeek} from '../worldgen/window-peek.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}};globalThis.document={createElement:()=>createCanvas(1280,720)}
const {world,scene,route}=windowPeekFixture(),p=world.players[ids[0]],k=35,W=1280,H=720,rad=Math.ceil((W+H*2)/k/4)+3
let warm=false;for(let i=0;i<32;i++)if(floraForView(scene,around(p,rad+19),()=>0).complete){warm=true;break}assert(warm)
const draw=(api,q,foot=true)=>{const c=createCanvas(W,H).getContext('2d'),xy=camera(p,k,q),masks=[];c.fillStyle='#41504a';c.fillRect(0,0,W,H)
 api(world,scene,ids[0],{c,xy,k,rad,queue:()=>{},box:()=>{},glow:()=>{},label:()=>{},vehicleOccluders:masks,footObserver:foot?p:undefined});return {rgba:c.getImageData(0,0,W,H).data,masks:masks.map(l=>l.plan.id)}
}
function equal(a,b){return Buffer.compare(Buffer.from(a.rgba),Buffer.from(b.rgba))===0}
function paired(q,foot=true){
 draw(before,q,foot);draw(drawDistrict,q,foot);const a=draw(before,q,foot),b=draw(drawDistrict,q,foot),old=draw(before,q,foot),next=draw(drawDistrict,q,foot);assert(equal(a,old)&&equal(b,next),'same actual fully prepared view stable');assert.deepEqual(old.masks,next.masks);return {old,next}
}
const {old,next}=paired(route.quarter),ring=windowPaneRing(route.pane,camera(p,k,route.quarter)),edges=ring.map((v,i)=>[pt(v),pt(ring[(i+1)%ring.length])]);let changed=0,inside=0,edge=0,outside=0
for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=(y*W+x)*4;if(old.rgba[i]===next.rgba[i]&&old.rgba[i+1]===next.rgba[i+1]&&old.rgba[i+2]===next.rgba[i+2]&&old.rgba[i+3]===next.rgba[i+3])continue
 changed++;const q={x:x+.5,y:y+.5};if(inRing(q,ring))inside++;else if(edges.some(([a,b])=>distance2(q,a,b)<1.5**2))edge++;else outside++
}
assert(inside>20,'actual native real visible floor within real pane');assert.equal(outside,0,'outside exact pane unchanged')
const opposite=paired((route.quarter+2)%4);assert(equal(opposite.old,opposite.next),'true actual opposite camera exact')
const noFoot=paired(route.quarter,false);assert(equal(noFoot.old,noFoot.next),'existing no-foot/cabin rendering exact')
const peek=makeWindowPeek();assert(projectedWindowArea(peek(scene,world,p,cameraSigns(route.quarter)),camera(p,k,route.quarter))>=45)
change(world,route.pane.id,{curtain:true});assert(!peek(scene,world,p,cameraSigns(route.quarter)));const curtain=paired(route.quarter);assert(equal(curtain.old,curtain.next),'actual opaque physical curtain exact original')
change(world,route.pane.id,{curtain:false,windowBoards:80});assert(!peek(scene,world,p,cameraSigns(route.quarter)));const board=paired(route.quarter);assert(equal(board.old,board.next),'actual board obstruction exact original')
console.log('ROTLINE_Q13_WINDOW_RASTER '+JSON.stringify({plan:route.plan.id,pane:route.pane.id,room:route.view.room,area:route.area,rays:route.view.rays,changed,inside,edge,outside,oppositeExact:true,curtainExact:true,boardExact:true,noFootExact:true}))
