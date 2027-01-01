import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {seatbeltFixture} from '../tests/seatbelt-fixture.ts'
import {roadBounds,roadSeat} from '../worldgen/road-vehicle-state.ts'
import {occupiedVehicleReveal} from '../district-cut.ts'
import {inShape} from '../worldgen/shape.ts'
import {storeyHeight} from '../district-stack.ts'
import {spawnHero,clear} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {floorOf} from '../interiors/layout.ts'
import {planAt} from '../worldgen/scene.ts'
import {playtest} from './playtest.mjs'
// Same real OSM sedan/position and original wrong-front Q rotation that
// reproduced the apparently floating vehicle in b0647dc. No added wall.
const ids=['00000000-0000-4000-8000-000000000121','00000000-0000-4000-8000-000000000122'],f=seatbeltFixture(ids),{world,scene,v,route}=f,b=roadBounds(v),W=1280,H=720,k=35,variant=process.env.ROTLINE_GHOST_VARIANT??'new'
const hospital=scene.plans.get('osm/way/298497551@0/0/0'),floor=floorOf(scene,hospital),steps=floor.fixtures.find(v=>v.link?.length>1&&clear(world,v.stand));assert.ok(steps)
const inside='00000000-0000-4000-8000-000000000123',actor=world.players[inside]=spawnHero(world,'medic',3);Object.assign(actor,steps.stand);readyActor(world,inside);assert.equal(planAt(scene,actor)?.id,hospital.id)
world.players[ids[0]].profile.look.topColor=3;world.players[ids[1]].profile.look.topColor=8
const state=w=>w.roadVehicles.find(o=>o.id===v.id),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function camera(pos,n,W=1280,H=720){const a=-n*Math.PI/2,c=Math.cos(a),s=Math.sin(a);return (x,y,h=0)=>[W/2+k*((c+s)*(x-pos.x)+(c-s)*(y-pos.y)),H/2+k*((c-s)*(x-pos.x)-(c+s)*(y-pos.y))/2-h*k]}
function ghosts(p,n){const a=-n*Math.PI/2,c=Math.cos(a),s=Math.sin(a),x=Math.sign(c-s),y=Math.sign(-(c+s));return [...Map.groupBy(scene.map.plans,p=>p.building)].filter(([id,plans])=>plans.some(q=>{const base=q.level*storeyHeight,top=base+storeyHeight,covers=h=>inShape({x:p.x+x*h,y:p.y+y*h},q.shape);return covers(top)||plans.length>1&&(covers(base)||covers((base+top)/2))})).map(([id])=>id)}
const originalWrong=[0,1,2,3].sort((a,b)=>Math.cos(v.yaw+Math.PI/4+b*Math.PI/2)-Math.cos(v.yaw+Math.PI/4+a*Math.PI/2))[0],views=[0,1,2,3].map(n=>({n,ghosts:ghosts(v,n)})),ghost=views.find(q=>q.n===originalWrong&&q.ghosts.length)??views.find(q=>q.ghosts.length),ordinary=views.find(q=>!q.ghosts.length);assert.ok(ghost&&ordinary,JSON.stringify(views));console.log('ACTUAL_REAL_FACADE_SOURCE',JSON.stringify({car:v.id,x:v.x,y:v.y,yaw:v.yaw,originalWrong,ghost,ordinary}))
const results=[];await playtest({world,port:5427,production:true,viewport:{width:W,height:H}},async({open})=>{
 const a=await open('ghost-driver',ids[0]),p=await open('ghost-passenger',ids[1]);await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>state(w).driver===a.id,'actual own driver');await p.page.bringToFront();await p.page.locator('#use').filter({hasText:'Сесть пассажиром'}).waitFor();await p.page.keyboard.press('e');await p.wait((_,w)=>state(w).passenger===p.id,'actual separate occupant');await a.wait((_,w)=>state(w).passenger===p.id,'same cabin peer')
 for(const x of [a,p]){await x.page.bringToFront();await x.page.mouse.move(640,360);for(let n=0;n<7;n++)await x.page.mouse.wheel(0,-120)}
 const rotations=new Map([[a,0],[p,0]])
 async function rotate(x,n){let from=rotations.get(x)??0;for(let i=0;i<(n-from+4)%4;i++)await x.page.keyboard.press('q');rotations.set(x,n);await x.page.waitForTimeout(100)}
 async function capture(x,label,n,expected,W=1280,H=720,includePixels=true){await x.page.bringToFront();await rotate(x,n);const car=state(x.world),r=occupiedVehicleReveal(car,car.yaw,b.halfLength,b.halfWidth,b.height,camera(x.me,n,W,H),k);await x.page.evaluate(()=>{performance.clearMeasures('rotline.draw');performance.clearMeasures('rotline.occupiedVehicleGhost')});await x.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=35,undefined,{timeout:15000});const sample=await x.page.evaluate(({r,includePixels})=>{
  const canvas=document.querySelector('canvas'),g=canvas.getContext('2d'),W=canvas.width,H=canvas.height,data=g.getImageData(0,0,W,H).data,inside=(x,y)=>{let hit=false;for(let i=0,j=r.ring.length-1;i<r.ring.length;j=i++){const a=r.ring[i],b=r.ring[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit}return hit},pixels=[],outside=[];
  if(includePixels)for(let y=100;y<H-110;y+=8)for(let x=280;x<W-150;x+=8){const i=(y*W+x)*4,packed=data[i]*65536+data[i+1]*256+data[i+2];if(inside(x,y))pixels.push(packed);else if(x<r.screen.left-8||x>r.screen.right+8||y<r.screen.top-8||y>r.screen.bottom+8)outside.push(packed)}
  const durations=name=>performance.getEntriesByName(name).map(e=>e.duration).sort((a,b)=>a-b),p95=a=>a.length?a[Math.ceil(a.length*.95)-1]:0,mask=performance.getEntriesByName('rotline.occupiedVehicleGhost');return {p95:p95(durations('rotline.draw')),mask:mask.length,maskP95:p95(durations('rotline.occupiedVehicleGhost')),maxMask:Math.max(0,...mask.map(e=>e.detail.width*e.detail.height)),pixels,outside}
 },{r,includePixels});if(variant==='new'){assert.equal(sample.mask>0,expected,label+' correct real occupancy/foreground selection');if(expected)assert.ok(sample.maxMask<500*360)}else assert.equal(sample.mask,0);await x.shot(variant+'-'+label);results.push({label,n,expected,...sample});console.log('ACTUAL_GHOST_SAMPLE',variant,label,sample.p95,sample.mask,sample.maskP95,sample.maxMask,sample.pixels.length,sample.outside.length)}
 await capture(a,'occupied-ghost',ghost.n,true);await capture(a,'ordinary-other-angle',ordinary.n,false);await p.page.setViewportSize({width:800,height:600});await capture(p,'passenger-compact-ghost',ghost.n,true,800,600,false)
 // Same actual native car moves down its existing physically checked route.
 await rotate(a,0);await a.page.bringToFront();const start={...state(a.world)};await a.page.keyboard.down(route.key.key);try{await a.wait((_,w)=>dist(state(w),start)>1.4,'actual car moves through real exterior route')}finally{await a.page.keyboard.up(route.key.key)}await a.page.keyboard.down('Space');try{await a.wait((_,w)=>state(w).speed===0,'real service brake parked')}finally{await a.page.keyboard.up('Space')}await p.wait((_,w)=>dist(state(w),start)>1.4,'actual passenger same moving native hull');const nextGhost=views.find(q=>ghosts(state(a.world),q.n).length);if(nextGhost)await capture(a,'occupied-after-motion',nextGhost.n,true,1280,720,false)
 // Leaving the car removes the local vehicle-only effect immediately.
 await p.page.bringToFront();await p.page.keyboard.press('e');await p.wait((_,w)=>!roadSeat(w,p.id),'actual passenger exits');await a.page.bringToFront();await a.page.keyboard.press('e');await a.wait((_,w)=>!roadSeat(w,a.id),'actual driver exits');await capture(a,'on-foot-near-parked-car',ghost.n,false,1280,720,false)
 const h=await open('ghost-existing-interior',inside);await h.page.bringToFront();await h.wait(p=>p.level===0,'real existing hospital interior');await h.page.evaluate(()=>{performance.clearMeasures('rotline.draw');performance.clearMeasures('rotline.occupiedVehicleGhost')});await h.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=25);assert.equal(await h.page.evaluate(()=>performance.getEntriesByName('rotline.occupiedVehicleGhost').length),0);await h.shot(variant+'-actual-interior-unchanged');
 console.log('ROTLINE_ACTUAL_GHOST_ROUTE',JSON.stringify({physicalTravel:dist(state(a.world),start),sameActualCar:v.id,actualDriverAndPassenger:true,ghost:ghost.ghosts,ordinary:ordinary.n,existingInterior:true,onFootMask:false}))
});if(process.env.ROTLINE_GHOST_REPORT)writeFileSync(process.env.ROTLINE_GHOST_REPORT,JSON.stringify(results))
