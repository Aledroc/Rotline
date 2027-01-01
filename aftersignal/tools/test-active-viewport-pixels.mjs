import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
// One actual native Chromium raster check: full viewport clipping including
// edge-straddling body, shadow, call ring and vehicle mask. Not live gameplay.
const id=randomUUID(),world=district('training',buildScene('training'));world.players[id]=spawnHero(world,'mechanic');world.mobs=[]
await playtest({world,port:5489},async({open})=>{
 const view=await open('active-viewport-pixels',id,{enter:false})
 const result=await view.page.evaluate(async()=>{
  const {infectedRenderer,proveActiveSpriteEnvelope,activeSpriteEnvelope,activeSpriteTouchesViewport}=await import('/infected/art.ts')
  const bounds=proveActiveSpriteEnvelope(),envelope=activeSpriteEnvelope
  if(!(bounds.left>envelope.left&&bounds.right<envelope.right&&bounds.top>envelope.top&&bounds.bottom<envelope.bottom))return {same:false,bounds}
  const baseline=infectedRenderer(true,false,true),candidate=infectedRenderer(true,false,true)
  const forms=['ordinary','fresh','limping','heavy','crawling','caller'],origins=['resident','shopper','medical','patient','technician','officer','visitor']
  const mobs=Array.from({length:120},(_,i)=>({uid:'viewport-'+i,x:i%12*2,y:Math.floor(i/12)*2,level:0,hp:100,cool:0,
   form:forms[i%6],origin:origins[Math.floor(i/6)%7],arms:[i%3*25,(i+1)%3*25],legs:[i%3*25,(i+2)%3*25]}))
  let pixels=0,maskPixels=0,culls=0,partial=0,configs=0
  for(let camera=0;camera<4;camera++)for(const zoom of [11,21,35])for(const dpr of [1,2]){
   const W=640*dpr,H=360*dpr,k=zoom*dpr,tick=++configs*2
   for(const [i,m] of mobs.entries()){
    const yaw=(i%8)*Math.PI/4+configs*.08;m.x+=Math.cos(yaw)*.16;m.y+=Math.sin(yaw)*.16
    if(i%11===0)m.strike={x:Math.cos(yaw),y:Math.sin(yaw),start:tick-(i%10),target:'diagnostic',hit:false}
    if(i%13===0)m.callAt=tick+8
    if(i%9===0)m.fallUntil=tick+((configs+i)%15)
   }
   baseline.observe(mobs,tick);candidate.observe(mobs,tick)
   const contexts=Array.from({length:4},()=>new OffscreenCanvas(W,H).getContext('2d',{willReadFrequently:true}))
   for(let i=2;i<4;i++){contexts[i].fillStyle='#616b78';contexts[i].fillRect(0,0,W,H);contexts[i].globalCompositeOperation='destination-out'}
   for(const [i,m] of mobs.entries()){
    // Real native screen placement at exact viewport sides and fractional
    // positions: fully outside, barely partial, inside, and high/low edge.
    const u=(i*89+configs*13)%(W-20)+10+.19,v=(i*61+configs*7)%(H-20)+10+.37
    const points=[[-3*k,v],[-.2*k,v],[W+3*k,v],[W+.2*k,v],[u,-2*k],[u,-.05*k],[u,H+4*k],[u,H+1.3*k],[u,v],[u+.11,v-.13]]
    const [x,y]=points[i%points.length],keep=activeSpriteTouchesViewport(x,y,k,W,H),privacy=(i+configs)%3===0
    baseline.paint(contexts[0],m,x,y,k,tick,camera,privacy);baseline.paintMask(contexts[2],m,x,y,k,tick,camera,privacy)
    if(keep){
     candidate.paint(contexts[1],m,x,y,k,tick,camera,privacy);candidate.paintMask(contexts[3],m,x,y,k,tick,camera,privacy)
     if(x<0||x>W||y<0||y>H)partial++
    }else culls++
   }
   for(const [a,b,mask] of [[0,1,false],[2,3,true]]){
    const x=contexts[a].getImageData(0,0,W,H).data,y=contexts[b].getImageData(0,0,W,H).data
    const u=new Uint32Array(x.buffer,x.byteOffset,x.byteLength/4),v=new Uint32Array(y.buffer,y.byteOffset,y.byteLength/4)
    for(let i=0;i<u.length;i++){if(u[i]!==v[i])return {same:false,bounds,camera,zoom,dpr,mask,pixel:i,old:u[i],culled:v[i]};if(mask)maskPixels++;else pixels++}
   }
  }
  // Individually prove a real partial body has alpha at each canvas edge
  // (not merely that a conservative mathematical gate kept it).
  const edgeCanvas=new OffscreenCanvas(240,160),edge=edgeCanvas.getContext('2d',{willReadFrequently:true}),m=mobs[13],k=21
  let visibleEdges=0
  for(const [x,y] of [[-.08*k,80],[240+.08*k,80],[120,-.05*k],[120,160+1.1*k]]){
   edge.clearRect(0,0,240,160);baseline.paint(edge,m,x,y,k,configs*2,0,false)
   if(!activeSpriteTouchesViewport(x,y,k,240,160))return {same:false,edge:[x,y]}
   const pixels=edge.getImageData(0,0,240,160).data
   if(pixels.some((v,i)=>i%4===3&&v>0))visibleEdges++
  }
  return {same:true,bounds,configs,pixels,maskPixels,culls,partial,visibleEdges,invalidKeeps:activeSpriteTouchesViewport(NaN,0,k,240,160)&&activeSpriteTouchesViewport(0,0,0,240,160)}
 })
 console.log('ROTLINE_ACTIVE_VIEWPORT_RGBA '+JSON.stringify(result))
 assert(result.same,JSON.stringify(result));assert.equal(result.bounds.poses,46080);assert.equal(result.configs,24)
 assert(result.culls>0&&result.partial>0&&result.visibleEdges===4&&result.invalidKeeps)
})
