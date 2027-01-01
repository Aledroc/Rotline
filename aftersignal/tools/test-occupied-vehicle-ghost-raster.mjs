import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {seatbeltFixture} from '../tests/seatbelt-fixture.ts'
import {occupiedVehicleReveal,removeOccupiedVehicleGhost,revealOverlaps,occupiedGhostSection} from '../district-cut.ts'
import {roadBounds} from '../worldgen/road-vehicle-state.ts'
import {orientedBox,inRing} from '../worldgen/shape.ts'
const f=seatbeltFixture(['p','q']),v=f.v,b=roadBounds(v),W=1280,H=720,k=35
const points=orientedBox(v,{x:Math.cos(v.yaw),y:Math.sin(v.yaw)},b.halfLength,b.halfWidth)[0]
for(let n=0;n<4;n++){
 const a=-n*Math.PI/2,c=Math.cos(a),s=Math.sin(a),project=(x,y,h=0)=>[W/2+k*((c+s)*(x-v.x)+(c-s)*(y-v.y)),H/2+k*((c-s)*(x-v.x)-(c+s)*(y-v.y))/2-h*k],r=occupiedVehicleReveal(v,v.yaw,b.halfLength,b.halfWidth,b.height,project,k)
 assert.ok(r.ring.length>=4&&r.ring.length<=8);for(const [x,y] of points)for(const h of [0,b.height]){const [u,z]=project(x,y,h);assert.ok(inRing({x:u,y:z},r.ring),'all genuine physical ground and roof vertices inside reveal')}
 assert.ok(r.screen.right-r.screen.left<500&&r.screen.bottom-r.screen.top<360);assert.ok(!revealOverlaps(r,{left:0,right:10,top:0,bottom:10}));assert.ok(revealOverlaps(r,{left:W/2-2,right:W/2+2,top:H/2-2,bottom:H/2+2}));
 const g=createCanvas(W,H).getContext('2d');g.fillStyle='#84928b';g.fillRect(0,0,W,H);const stack={left:180,right:1100,top:50,bottom:690},section=removeOccupiedVehicleGhost(g,r,stack);assert.deepEqual(section,occupiedGhostSection(r,stack,W,H));assert.equal(g.getImageData(W/2,H/2,1,1).data[3],0,'actual ground contact revealed');const d=g.getImageData(0,0,W,H).data;let full=0,partial=0,far=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const alpha=d[(y*W+x)*4+3];if(x<section.left-2||x>section.right+2||y<section.top-2||y>section.bottom+2){assert.equal(alpha,255);far++}else if(alpha===0)full++;else if(alpha<255)partial++}
 assert.ok(full>2500&&partial>500&&far>W*H*.65);assert.equal(g.getImageData(W/2,120,1,1).data[3],0,'sliced from real upper edge');assert.equal(g.getImageData(W/2,650,1,1).data[3],0,'sliced to real ground edge');assert.equal(g.getImageData(W/2,710,1,1).data[3],255,'outside actual stack unchanged');assert.equal(g.globalCompositeOperation,'source-over');assert.equal(g.globalAlpha,1);console.log('ROTLINE_GHOST_NATIVE',n,JSON.stringify({full,partial,far,box:r.screen}))
}
