import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {roadWheelFixture} from '../tests/road-wheel-fixture.ts'
import {vehicleActorLayer,foregroundActor,nearestHullEdge} from '../vehicle-actor-depth.ts'
import {roadBounds} from '../worldgen/road-vehicle-state.ts'
import {orientedBox} from '../worldgen/shape.ts'
import {clear} from '../sim.ts'
import {traversable} from '../worldgen/scene.ts'
import {playtest} from './playtest.mjs'
// The identical real OSM sedan and mechanic front-left approach shown by
// Q2.2 wheel screenshots: old global hull corner visibly hid the torso.
// This is an actual saved initial position; movement to other view is native.
const ids=['00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102'],{world,scene,first:f,second:g}=roadWheelFixture(ids),car=f.v,b=roadBounds(car),W=1280,H=720,k=35,variant=process.env.ROTLINE_DEPTH_VARIANT??'new'
function geometry(pos,n){const a=-n*Math.PI/2,c=Math.cos(a),s=Math.sin(a),project=(x,y,h=0)=>[W/2+k*((c+s)*(x-pos.x)+(c-s)*(y-pos.y)),H/2+k*((c-s)*(x-pos.x)-(c+s)*(y-pos.y))/2-h*k],hull=orientedBox(car,{x:Math.cos(car.yaw),y:Math.sin(car.yaw)},b.halfLength,b.halfWidth),layer=vehicleActorLayer(hull,car,project,k,b.halfLength,b.halfWidth,b.height)
 const x=W/2,y=H/2,edge=nearestHullEdge(layer.ground,Math.max(layer.left,Math.min(layer.right,x)));return {n,foreground:foregroundActor(layer,pos,x,y,k*1.05),margin:Math.min(y-edge,layer.near-y),behind:y<edge-3&&x>layer.left+5&&x<layer.right-5,overlap:x>layer.left+4&&x<layer.right-4,edge,global:layer.near}}
const angles=pos=>[0,1,2,3].map(n=>geometry(pos,n)),best=(pos,exclude=-1)=>angles(pos).filter(a=>a.foreground&&a.overlap&&a.n!==exclude).sort((a,b)=>b.margin-a.margin)[0]
const first=best(f.wheel),back=angles(f.wheel).find(a=>a.behind);assert.ok(first&&back,JSON.stringify({actual:f.wheel,angles:angles(f.wheel)}))
const at=(x,y)=>({...f.wheel,x:car.x+x*Math.cos(car.yaw)-y*Math.sin(car.yaw),y:car.y+x*Math.sin(car.yaw)+y*Math.cos(car.yaw)}),corner=at(b.halfLength+.56,b.halfWidth+.57)
const candidates=[{target:at(b.halfLength+.56,0),path:[corner,at(b.halfLength+.56,0)]},{target:at(b.halfLength+.60,-.30),path:[corner,at(b.halfLength+.60,-.30)]},{target:at(.08,b.halfWidth+.52),path:[at(.08,b.halfWidth+.52)]},{target:at(-1.32,b.halfWidth+.52),path:[at(-1.32,b.halfWidth+.52)]}]
const next=candidates.map(q=>({...q,view:best(q.target,first.n)})).filter(q=>q.view&&q.path.every(p=>clear(world,p))&&q.path.every((p,i)=>traversable(scene,world,i?q.path[i-1]:f.wheel,p,'walk'))).sort((a,b)=>b.view.margin-a.view.margin)[0]
assert.ok(next,'actual second different-camera accessible foreground edge');console.log('Actual OSM depth fixture',JSON.stringify({car:car.id,first,back,next:next.view}))
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,target,near=.16){await v.page.bringToFront();const kb=v.page.keyboard;await kb.down('c');try{for(let i=0;i<75;i++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return;const dot=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y),n=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b)
 for(const a of n.keys)await kb.down(a);await v.page.waitForTimeout(d>.6?130:65);for(const a of n.keys.slice().reverse())await kb.up(a);await v.page.waitForTimeout(70)
 }assert.fail('native walking cannot reach actual local hull edge')}finally{await kb.up('c')}}
const summary=[]
await playtest({world,port:5394,production:true,viewport:{width:W,height:H}},async({open})=>{
 const a=await open('vehicle-depth-actor',ids[0]);await a.page.bringToFront();for(let n=0;n<7;n++)await a.page.mouse.wheel(0,-100)
 async function capture(label,n,expect){
  const actual=geometry(a.me,n);assert.equal(expect?actual.foreground:actual.behind,true,'actual actor feet must really be '+(expect?'foreground':'behind')+' '+JSON.stringify(actual))
  for(let i=0;i<n;i++)await a.page.keyboard.press('q');await a.page.waitForTimeout(150)
  await a.page.evaluate(()=>{performance.clearMeasures('rotline.draw');performance.clearMeasures('rotline.vehicleActorMask')})
  await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=35,undefined,{timeout:15000})
  const sample=await a.page.evaluate(()=>{
   const canvas=document.querySelector('canvas'),g=canvas.getContext('2d'),x=Math.floor(canvas.width/2),y=Math.floor(canvas.height/2),rgba=g.getImageData(x-25,y-61,50,48).data;let orange=0
   // Existing mechanic actual native orange clothing, excluding the brown
   // sedan/gray asphalt; count body-color pixels only in the actual torso ROI.
   for(let i=0;i<rgba.length;i+=4){const r=rgba[i],g=rgba[i+1],b=rgba[i+2];if(r>90&&r>g*1.42&&g>b*1.34)orange++}
   const draw=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b),mask=performance.getEntriesByName('rotline.vehicleActorMask'),dur=mask.map(m=>m.duration).sort((a,b)=>a-b)
   return {orange,frames:draw.length,p95:draw[Math.ceil(draw.length*.95)-1],maskCount:mask.length,maskP95:dur.length?dur[Math.ceil(dur.length*.95)-1]:0,maxScratch:mask.reduce((n,m)=>Math.max(n,m.detail.width*m.detail.height),0)}
  })
  if(variant==='new')assert.equal(sample.maskCount>0,expect,'actual scratch activates only proven foreground at '+label)
  else assert.equal(sample.maskCount,0)
  summary.push({label,view:n,expect,geometry:actual,...sample});await a.shot('actual-depth-'+variant+'-'+label)
  if(n)for(let i=n;i<4;i++)await a.page.keyboard.press('q')
 }
 await capture('front-left',first.n,true);await capture('behind',back.n,false)
 const start={x:a.me.x,y:a.me.y};for(const p of next.path)await steer(a,p)
 assert.ok(Math.hypot(a.me.x-start.x,a.me.y-start.y)>.6,'actual keyboard move to next local hull edge')
 await capture('other-edge',next.view.n,true)
 console.log('ROTLINE_ACTOR_DEPTH_'+variant+' '+JSON.stringify(summary))
})
if(process.env.ROTLINE_DEPTH_RESULT)writeFileSync(process.env.ROTLINE_DEPTH_RESULT,JSON.stringify(summary))
