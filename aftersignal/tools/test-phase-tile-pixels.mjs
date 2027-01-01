import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
// One focused actual Chromium raster scenario; not live gameplay.
const id=randomUUID(),world=district('training',buildScene('training'));world.players[id]=spawnHero(world,'mechanic');world.mobs=[]
await playtest({world,port:5487},async({open})=>{
 const view=await open('phase-pixel-proof',id,{enter:false})
 const result=await view.page.evaluate(async()=>{
  const {infectedRenderer,proveNativePhasePixels}=await import('/infected/art.ts')
  const proof=proveNativePhasePixels();if(!proof.same)return {proof}
  const baseline=infectedRenderer(true,true,false),candidate=infectedRenderer(true,true,true)
  const forms=['ordinary','fresh','limping','heavy','crawling','caller'],origins=['resident','shopper','medical','patient','technician','officer','visitor']
  const mobs=Array.from({length:120},(_,i)=>({uid:'phase-pixel-'+i,x:i%12*2,y:Math.floor(i/12)*2,level:0,hp:100,cool:0,
   form:forms[i%forms.length],origin:origins[Math.floor(i/6)%origins.length],arms:[i%3*25,(i+1)%3*25],legs:[i%3*25,(i+2)%3*25]}))
  const size=80,width=12*size,height=10*size,contexts=[new OffscreenCanvas(width,height),new OffscreenCanvas(width,height)].map(c=>c.getContext('2d',{willReadFrequently:true}))
  let pixels=0
  for(let n=0;n<16;n++){
   const tick=n*2
   for(const [i,m] of mobs.entries()){
    const yaw=(i%8)*Math.PI/4+n*.08;m.x+=Math.cos(yaw)*.16;m.y+=Math.sin(yaw)*.16
    if(i%11===0)m.strike={x:Math.cos(yaw),y:Math.sin(yaw),start:tick-(i%10),target:'diagnostic',hit:false}
    if(i%13===0)m.callAt=tick+8
    if(i%9===0)m.fallUntil=tick+((n+i)%15)
   }
   for(const [index,renderer] of [baseline,candidate].entries()){
    const c=contexts[index];c.clearRect(0,0,width,height);renderer.observe(mobs,tick)
    for(const [i,m] of mobs.entries())renderer.paint(c,m,i%12*size+size/2+.19,Math.floor(i/12)*size+60+.37,20+n%3*.7,tick,n%4,(n+i)%3===0)
   }
   const data=contexts.map(c=>c.getImageData(0,0,width,height).data),a=new Uint32Array(data[0].buffer,data[0].byteOffset,data[0].byteLength/4),b=new Uint32Array(data[1].buffer,data[1].byteOffset,data[1].byteLength/4)
   for(let i=0;i<a.length;i++){if(a[i]!==b[i])return {proof,paired:{same:false,frame:n,pixel:i,old:a[i],alias:b[i],pixels}};pixels++}
  }
  return {proof,paired:{same:true,pixels,baseline:baseline.activeStats(),candidate:candidate.activeStats()}}
 })
 console.log('ROTLINE_PHASE_RGBA '+JSON.stringify(result))
 assert(result.proof.same,JSON.stringify(result.proof))
 assert(result.proof.comparisons===11520)
 assert(result.paired?.same,JSON.stringify(result.paired))
 assert(result.paired.candidate.cached<=256&&result.paired.candidate.created<=256)
 assert(result.paired.candidate.phaseAliasHits>0,'actual native paired cache reused equivalent phase')
})
