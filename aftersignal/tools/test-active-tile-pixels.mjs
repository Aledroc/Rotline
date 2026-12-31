import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'

// Focused pixel diagnostic using the actual native renderer module in real
// Chromium. These isolated poses are not represented as live gameplay.
const id=randomUUID(),world=district('training',buildScene('training'))
world.players[id]=spawnHero(world,'mechanic');world.mobs=[]
await playtest({world,port:5262},async({open})=>{
 const view=await open('tile-pixels',id,{enter:false})
 const result=await view.page.evaluate(async()=>{
  const {infectedRenderer}=await import('/infected/art.ts')
  const baseline=infectedRenderer(false,true),pooled=infectedRenderer(true,true)
  const forms=['ordinary','fresh','limping','heavy','crawling','caller']
  const origins=['resident','shopper','medical','patient','technician','officer','visitor']
  const mobs=Array.from({length:120},(_,i)=>({uid:'pixel-'+i,x:i%12*2,y:Math.floor(i/12)*2,level:0,hp:100,cool:0,
   form:forms[i%forms.length],origin:origins[Math.floor(i/6)%origins.length],
   ...(i%12===4?{appearanceForm:'heavy'}:{}),
   arms:[i%3*15,(i+1)%3*15],legs:[i%2*20,(i+1)%2*20]}))
  const size=80,width=12*size,height=10*size
  const canvases=[new OffscreenCanvas(width,height),new OffscreenCanvas(width,height)],contexts=canvases.map(c=>c.getContext('2d',{willReadFrequently:true}))
  let compared=0
  for(let n=0;n<16;n++){
   const tick=n*2
   for(const [i,m] of mobs.entries()){
    const yaw=(i%8)*Math.PI/4+n*.08
    m.x+=Math.cos(yaw)*.16;m.y+=Math.sin(yaw)*.16
    if(i%11===0)m.strike={x:Math.cos(yaw),y:Math.sin(yaw),start:tick-(i%10),target:'diagnostic',hit:false}
    if(i%13===0)m.callAt=tick+8
    if(i%9===0)m.fallUntil=tick+((n+i)%15)
   }
   for(const [index,renderer] of [baseline,pooled].entries()){
    const context=contexts[index];context.clearRect(0,0,width,height)
    renderer.observe(mobs,tick)
    for(const [i,m] of mobs.entries())renderer.paint(context,m,i%12*size+size/2,Math.floor(i/12)*size+60,20,tick,n%4,(n+i)%3===0)
   }
   const data=contexts.map(c=>c.getImageData(0,0,width,height).data)
   const a=new Uint32Array(data[0].buffer,data[0].byteOffset,data[0].byteLength/4),b=new Uint32Array(data[1].buffer,data[1].byteOffset,data[1].byteLength/4)
   for(let i=0;i<a.length;i++){if(a[i]!==b[i])return {same:false,frame:n,pixel:i,old:a[i],recycled:b[i]};compared++}
  }
  return {same:true,compared,baseline:baseline.activeStats(),pooled:pooled.activeStats()}
 })
 assert.ok(result.same,JSON.stringify(result))
 assert.ok(result.baseline.created>result.baseline.capacity,'pose diagnostic reaches FIFO evictions')
 assert.ok(result.pooled.reused>0&&result.pooled.created<=result.pooled.capacity,'full reset reuse supported and bounded')
 assert.equal(result.baseline.misses,result.pooled.misses)
 assert.equal(result.baseline.cached,result.pooled.cached)
 console.log('ROTLINE_TILE_PIXEL_EXACT '+JSON.stringify(result))
})
