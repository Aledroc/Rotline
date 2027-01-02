import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
// One focused actual Chromium raster scenario; previous exact source is
// generated from the accepted parent by the isolated workflow, never shipped.
const id=randomUUID(),world=district('training',buildScene('training'));world.players[id]=spawnHero(world,'mechanic');world.mobs=[]
await playtest({world,port:5487},async({open})=>{
 const view=await open('limb-pixel-proof',id,{enter:false})
 const result=await view.page.evaluate(async()=>{
  const {infectedRenderer,proveNativeLimbPose,activeSpriteEnvelope,proveActiveSpriteEnvelope}=await import('/infected/art.ts')
  const {infectedRenderer:previousRenderer,previousUncroppedLimb}=await import('/infected/art-baseline-q11.ts')
  const proof=proveNativeLimbPose(previousUncroppedLimb),envelope=proveActiveSpriteEnvelope()
  if(envelope.left<activeSpriteEnvelope.left||envelope.right>activeSpriteEnvelope.right||envelope.top<activeSpriteEnvelope.top||envelope.bottom>activeSpriteEnvelope.bottom)throw Error('existing actual viewport envelope invalid')
  const before=previousRenderer(true,true,true),after=infectedRenderer(true,true,true)
  const forms=['ordinary','fresh','limping','heavy','crawling','caller'],origins=['resident','shopper','medical','patient','technician','officer','visitor']
  const mobs=Array.from({length:48},(_,i)=>({uid:'limb-pixel-'+i,x:i%8*2,y:Math.floor(i/8)*2,level:0,hp:100,cool:0,
   form:forms[Math.floor(i/8)],origin:origins[i%7],arms:[0,0],legs:[0,0]}))
  const size=128,width=8*size,height=6*size,contexts=[new OffscreenCanvas(width,height),new OffscreenCanvas(width,height)].map(c=>c.getContext('2d',{willReadFrequently:true}))
  const equal=(label,counts)=>{
   const data=contexts.map(c=>c.getImageData(0,0,width,height).data),a=new Uint32Array(data[0].buffer,data[0].byteOffset,data[0].byteLength/4),b=new Uint32Array(data[1].buffer,data[1].byteOffset,data[1].byteLength/4)
   for(let i=0;i<a.length;i++){if(a[i]!==b[i])throw Error(label+' pixel '+i);counts.n++}
  }
  const healthy={n:0},corpse={n:0};let healthyParts=0
  for(let n=0;n<10;n++){
   const tick=n*2
   for(const [i,m] of mobs.entries()){
    const yaw=(i%8)*Math.PI/4;m.x+=Math.cos(yaw)*.16;m.y+=Math.sin(yaw)*.16
    if(i%11===0)m.strike={x:Math.cos(yaw),y:Math.sin(yaw),start:tick-(i+n)%13,target:'diagnostic',hit:false}
    if(i%13===0)m.callAt=tick+8
    if(i%9===0)m.fallUntil=tick+((n+i)%15)
    if(i%5===0)m.rushUntil=tick+3
   }
   for(const [index,renderer] of [before,after].entries()){
    const c=contexts[index];c.clearRect(0,0,width,height);renderer.observe(mobs,tick)
    for(const [i,m] of mobs.entries())renderer.paint(c,m,i%8*size+size/2+.19,Math.floor(i/8)*size+90+.37,22+n%3*3.1,tick,n%4,(n+i)%3===0)
   }
   equal('healthy previous vs current '+n,healthy)
   for(const m of mobs){if(JSON.stringify(before.parts(m,tick,n%4))!==JSON.stringify(after.parts(m,tick,n%4)))throw Error('healthy hit parts changed');healthyParts++}
  }
  const bodies=mobs.map((m,i)=>({uid:m.uid,at:0,yaw:(i%8)*Math.PI/4,x:m.x,y:m.y,level:0,form:m.form,origin:m.origin,
   arms:[i%3*25,(i+1)%3*25].map(x=>Math.min(45,x)),legs:[(i+2)%3*25,i%3*25].map(x=>Math.min(45,x))}))
  for(let n=0;n<4;n++){
   for(const [index,renderer] of [before,after].entries()){
    const c=contexts[index];c.clearRect(0,0,width,height)
    for(const [i,m] of bodies.entries())renderer.paintCorpse(c,m,i%8*size+size/2,Math.floor(i/8)*size+size/2,25,100,n,n%2===0)
   }
   equal('original settled wounded corpses '+n,corpse)
  }
  return {proof,healthyPixels:healthy.n,healthyParts,corpsePixels:corpse.n,oldActive:before.activeStats(),newActive:after.activeStats(),oldCorpse:before.corpseStats(),newCorpse:after.corpseStats(),envelope}
 })
 console.log('ROTLINE_LIMB_NATIVE_PIXELS '+JSON.stringify(result))
 assert.equal(result.proof.arms,288);assert.equal(result.proof.legs,288);assert.equal(result.proof.phasePairs,3024);assert(result.proof.noNewOutsideInk)
 assert.equal(result.healthyParts,480);assert(result.healthyPixels>1e6&&result.corpsePixels>1e6)
 assert(result.newActive.cached<=256&&result.newActive.created<=256&&result.newCorpse.cached<=128)
})
