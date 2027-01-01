import test from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {orientedBox} from '../worldgen/shape.ts'
import {vehicleActorLayer,foregroundActor,nearestHullEdge,addVehicleActorMask,vehicleActorCompositor} from '../vehicle-actor-depth.ts'
const asCanvas=(c:ReturnType<typeof createCanvas>)=>c as unknown as HTMLCanvasElement
const asContext=(c:ReturnType<typeof createCanvas>)=>c.getContext('2d') as unknown as CanvasRenderingContext2D
test('Actual local oriented hull edge correct in every camera and yaw; near nose bug only where earlier actor is actually foreground',()=>{
 let bugs=0,behind=0
 for(let angle=0;angle<4;angle++)for(const yaw of [0,.37,Math.PI/4,Math.PI/2,2.1]){
  const a=angle*Math.PI/2,cs=Math.cos(a),sn=Math.sin(a),project=(x:number,y:number,h=0)=>[200+35*((cs+sn)*x+(cs-sn)*y),200+35*((cs-sn)*x-(cs+sn)*y)/2-35*h],c=Math.cos(yaw),s=Math.sin(yaw),p={x:0,y:0,level:0},hull=orientedBox(p,{x:c,y:s},2.4,1.04),layer=vehicleActorLayer(hull,p,project,35,2.4,1.04,2.08)
  for(const [x,y] of [[2.88,0],[-2.88,0],[1.3,1.52],[1.3,-1.52],[-1.3,1.52],[-1.3,-1.52]]){
   const q={x:x*c-y*s,y:x*s+y*c,level:0},[u,v]=project(q.x,q.y),col=Math.max(layer.left,Math.min(layer.right,u)),edge=nearestHullEdge(layer.ground,col)
   const mask=foregroundActor(layer,q,u,v,35)
   if(mask){bugs++;assert.ok(v>edge&&v<layer.near);assert.equal(foregroundActor(layer,{...q,level:1},u,v,35),false);assert.equal(foregroundActor(layer,{...q,track:{lane:'test',deck:1}},u,v,35),false)}
   if(v<=edge){behind++;assert.equal(mask,false)}
  }
  assert.equal(foregroundActor(layer,p,200,200,30),false)
 }
 assert.ok(bugs>=20&&behind>=20,`actual false global depth cases ${bugs}, true behind ${behind}`)
})
test('Single bounded reused bitmap preserves previous scene incl foreground wall pixels; no-mask exact and no broad repaint',()=>{
 const canvas=createCanvas(300,220),g=asContext(canvas),project=(x:number,y:number,h=0)=>[150+35*(x+y),150+17.5*(x-y)-35*h],p={x:0,y:0,level:0},layer=vehicleActorLayer(orientedBox(p,{x:1,y:0},2.4,1.04),p,project,35,2.4,1.04,1.46)
 let made=0;const comp=vehicleActorCompositor(()=>{made++;return asCanvas(createCanvas(1,1))})
 const fill=(c:CanvasRenderingContext2D)=>{c.fillStyle='#748899';c.fillRect(60,40,170,135)},background=()=>{g.fillStyle='#303638';g.fillRect(0,0,300,220)}
 background();fill(g);const original=g.getImageData(0,0,300,220).data
 background();comp.paint(g,layer,fill);assert.deepEqual(g.getImageData(0,0,300,220).data,original);assert.equal(made,0)
 // Choose exact earlier foreground position (ray local edge), and compare
 // the revealed actual earlier red body with a green foreground wall stripe.
 const point={x:1.3,y:-1.52,level:0},[x,y]=project(point.x,point.y),mask=(c:CanvasRenderingContext2D)=>{c.fillStyle='#c75c31';c.fillRect(x-8,y-48,16,48)}
 assert.ok(foregroundActor(layer,point,x,y,35));addVehicleActorMask([layer],point,x,y,35,mask);assert.equal(layer.masks.length,1)
 background();mask(g);g.fillStyle='#549663';g.fillRect(x-8,y-32,16,6)
 comp.paint(g,layer,fill)
 const pixel=(x:number,y:number)=>[...g.getImageData(Math.round(x),Math.round(y),1,1).data]
 assert.deepEqual(pixel(x,y-38),[199,92,49,255]);assert.deepEqual(pixel(x,y-30),[84,150,99,255]);assert.deepEqual(pixel(x+20,y-38),[116,136,153,255]);assert.equal(made,1)
 background();comp.paint(g,layer,fill);assert.equal(made,1);assert.deepEqual(pixel(x,y-38),[48,54,56,255]);assert.deepEqual(pixel(x+20,y-38),[116,136,153,255])
})
