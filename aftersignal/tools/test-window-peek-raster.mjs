import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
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
const k=35,W=1280,H=720,rad=Math.ceil((W+H*2)/k/4)+3
function draw(api,w,scene,q,foot=true){const p=w.players[ids[0]],c=createCanvas(W,H).getContext('2d'),xy=camera(p,k,q),masks=[];c.fillStyle='#41504a';c.fillRect(0,0,W,H);performance.clearMarks('rotline.windowPeek')
 api(w,scene,ids[0],{c,xy,k,rad,queue:()=>{},box:()=>{},glow:()=>{},label:()=>{},vehicleOccluders:masks,footObserver:foot?p:undefined,profile:true});
 return {rgba:c.getImageData(0,0,W,H).data,masks:masks.map(l=>l.plan.id),canvas:c.canvas,marks:performance.getEntriesByName('rotline.windowPeek').map(e=>e.detail)}
}
function equal(a,b){return Buffer.compare(Buffer.from(a.rgba),Buffer.from(b.rgba))===0}
function warm(w,scene){let ready=false;for(let i=0;i<32;i++)if(floraForView(scene,around(w.players[ids[0]],rad+19),()=>0).complete){ready=true;break}assert(ready)}
function paired(w,scene,q,foot=true){
 warm(w,scene);draw(before,w,scene,q,foot);draw(drawDistrict,w,scene,q,foot);const a=draw(before,w,scene,q,foot),b=draw(drawDistrict,w,scene,q,foot),old=draw(before,w,scene,q,foot),next=draw(drawDistrict,w,scene,q,foot);assert(equal(a,old)&&equal(b,next),'same actual fully prepared view stable');assert.deepEqual(old.masks,next.masks);return {old,next}
}
function differences(old,next,ring){
 const edges=ring.map((v,i)=>[pt(v),pt(ring[(i+1)%ring.length])]);let changed=0,inside=0,edge=0,outside=0
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=(y*W+x)*4;if(old.rgba[i]===next.rgba[i]&&old.rgba[i+1]===next.rgba[i+1]&&old.rgba[i+2]===next.rgba[i+2]&&old.rgba[i+3]===next.rgba[i+3])continue
  changed++;const q={x:x+.5,y:y+.5};if(inRing(q,ring))inside++;else if(edges.some(([a,b])=>distance2(q,a,b)<1.5**2))edge++;else outside++
 }
 return {changed,inside,edge,outside}
}
let count=0,last,best=0
const {world,scene,route}=windowPeekFixture(({world:w,scene:s,route:r})=>{
 if(++count>12)assert.fail('actual native projected panes occluded or too small in bounded real sample: '+JSON.stringify(last))
 const pair=paired(w,s,r.quarter),ring=windowPaneRing(r.pane,camera(w.players[ids[0]],k,r.quarter)),result=differences(pair.old,pair.next,ring),mark=pair.next.marks.find(v=>v.pane===r.pane.id)
 last={plan:r.plan.id,pane:r.pane.id,quarter:r.quarter,projected:r.area,...result,actualDraw:mark??null};console.log('ROTLINE_Q13_WINDOW_CANDIDATE '+JSON.stringify(last))
 if(process.env.MAP_OUT&&(count===1||result.inside>20||(mark?.area??0)>best)){best=Math.max(best,mark?.area??0);mkdirSync(process.env.MAP_OUT,{recursive:true});for(const [name,v] of [['old',pair.old],['new',pair.next]])writeFileSync(join(process.env.MAP_OUT,'diagnostic-window-'+(count===1?'first':'best')+'-'+name+'.png'),v.canvas.toBuffer('image/png'))}
 assert.equal(result.outside,0,'actual outside exact pane unchanged')
 return !!mark&&result.inside>20
}),p=world.players[ids[0]]
if(process.env.WINDOW_PICK)writeFileSync(process.env.WINDOW_PICK,JSON.stringify({plan:route.plan.id,pane:route.pane.id,start:route.start,quarter:route.quarter}))
const {old,next}=paired(world,scene,route.quarter),result=differences(old,next,windowPaneRing(route.pane,camera(p,k,route.quarter)))
assert(result.inside>20,'actual native real visible floor within real pane');assert.equal(result.outside,0,'outside exact pane unchanged')
const opposite=paired(world,scene,(route.quarter+2)%4);assert(equal(opposite.old,opposite.next),'true actual opposite camera exact')
const noFoot=paired(world,scene,route.quarter,false);assert(equal(noFoot.old,noFoot.next),'existing no-foot/cabin rendering exact')
const peek=makeWindowPeek();assert(projectedWindowArea(peek(scene,world,p,cameraSigns(route.quarter)),camera(p,k,route.quarter))>=45)
change(world,route.pane.id,{curtain:true});assert(!peek(scene,world,p,cameraSigns(route.quarter)));const curtain=paired(world,scene,route.quarter);assert(equal(curtain.old,curtain.next),'actual opaque physical curtain exact original')
change(world,route.pane.id,{curtain:false,windowBoards:80});assert(!peek(scene,world,p,cameraSigns(route.quarter)));const board=paired(world,scene,route.quarter);assert(equal(board.old,board.next),'actual board obstruction exact original')
console.log('ROTLINE_Q13_WINDOW_RASTER '+JSON.stringify({plan:route.plan.id,pane:route.pane.id,room:route.view.room,area:route.area,rays:route.view.rays,...result,oppositeExact:true,curtainExact:true,boardExact:true,noFootExact:true,candidates:count}))
