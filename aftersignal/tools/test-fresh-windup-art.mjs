import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
// One focused native Chromium art proof. The prior exact art source is
// copied into the isolated runner only, never delivered or shipped.
const id=randomUUID(),world=district('training',buildScene('training'));world.players[id]=spawnHero(world,'mechanic');world.mobs=[]
await playtest({world,port:5487},async({open})=>{
 const view=await open('fresh-windup-native-art',id,{enter:false})
 const result=await view.page.evaluate(async()=>{
  const {infectedRenderer,proveNativeFreshWindup}=await import('/infected/art.ts')
  const {infectedRenderer:previousRenderer}=await import('/infected/art-baseline-fresh.ts')
  const proof=proveNativeFreshWindup(),before=previousRenderer(true,true,true),after=infectedRenderer(true,true,true)
  const forms=['ordinary','fresh','limping','heavy','crawling','caller'],origins=['resident','shopper','medical','patient','technician','officer','visitor']
  const rows=Array.from({length:48},(_,i)=>({uid:'fresh-raster-'+i,x:i%8*2,y:Math.floor(i/8)*2,level:0,hp:100,cool:0,form:forms[Math.floor(i/8)],origin:origins[i%7],arms:i%3===0?[45,0]:[0,0],legs:[0,0]}))
  const size=128,w=size*8,h=size*6,g=[new OffscreenCanvas(w,h),new OffscreenCanvas(w,h)].map(c=>c.getContext('2d',{willReadFrequently:true}))
  let exactPixels=0,exactParts=0,warnDiff=0
  for(let n=0;n<5;n++){
   const tick=n*2
   for(const [i,m] of rows.entries()){
    const yaw=(i%8)*Math.PI/4;m.x+=Math.cos(yaw)*.16;m.y+=Math.sin(yaw)*.16
    if(i%11===0)m.strike={x:Math.cos(yaw),y:Math.sin(yaw),start:tick-(i+n)%13,target:'test',hit:false}
    if(i%13===0)m.callAt=tick+8
    if(i%9===0)m.fallUntil=tick+((n+i)%15)
    if(i%5===0)m.rushUntil=tick+3
   }
   for(const [j,r] of [before,after].entries()){const c=g[j];c.clearRect(0,0,w,h);r.observe(rows,tick);for(const [i,m] of rows.entries())r.paint(c,m,i%8*size+size/2+.19,Math.floor(i/8)*size+90+.37,22+n%3*3.1,tick,n%4,(n+i)%3===0)}
   const imgs=g.map(c=>c.getImageData(0,0,w,h).data),x=new Uint32Array(imgs[0].buffer),y=new Uint32Array(imgs[1].buffer)
   for(let i=0;i<x.length;i++){if(x[i]!==y[i])throw Error('absent-warning prior native raster '+n+' pixel '+i);exactPixels++}
   for(const m of rows){if(JSON.stringify(before.parts(m,tick,n%4))!==JSON.stringify(after.parts(m,tick,n%4)))throw Error('absent-warning hit parts changed');exactParts++}
  }
  const alert=Array.from({length:8},(_,i)=>({uid:'fresh-alert-'+i,x:i*2,y:0,level:0,hp:100,cool:0,form:'fresh',origin:origins[i%7],arms:i%2===0?[45,0]:[0,0],legs:[0,0]})),images=[new OffscreenCanvas(size*8,size),new OffscreenCanvas(size*8,size)].map(c=>c.getContext('2d',{willReadFrequently:true}))
  before.reset();after.reset();before.observe(alert,20);after.observe(alert,20)
  for(const [i,m] of alert.entries()){m.x+=Math.cos(i*Math.PI/4)*.135;m.y+=Math.sin(i*Math.PI/4)*.135;m.rushWindupUntil=31}
  for(const [j,r] of [before,after].entries()){r.observe(alert,21);for(const [i,m] of alert.entries())r.paint(images[j],m,i*size+size/2+.2,91.3,30,21,0,false)}
  for(let i=0;i<8;i++){
   const x=images[0].getImageData(i*size,0,size,size).data,y=images[1].getImageData(i*size,0,size,size).data;let changed=0
   for(let k=0;k<x.length;k+=4)if(x[k]!==y[k]||x[k+1]!==y[k+1]||x[k+2]!==y[k+2]||x[k+3]!==y[k+3])changed++
   if(!changed)throw Error('actual observable native warning absent in direction '+i);warnDiff+=changed
  }
  const a=before.activeStats(),b=after.activeStats();if(a.capacity!==b.capacity||b.capacity!==256)throw Error('existing bounded cache changed')
  return {...proof,exactPixels,exactParts,warningNativeDirections:8,warnDiff,capacity:b.capacity}
 })
 assert.equal(result.warningNativeDirections,8);console.log('ROTLINE_REAL_FRESH_WINDUP_ART '+JSON.stringify(result))
})
