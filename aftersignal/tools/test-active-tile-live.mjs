import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {traversable} from '../worldgen/scene.ts'
import {populate} from '../infected/origin.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'

// Actual production client render comparison: same isolated prior save,
// 120 living, naturally moving bodies, no movement/state injection after join.
const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),player=world.players[id]=spawnHero(world,'mechanic')
world.store.seed='rotline-moving-art-ab-v1';world.mobs=[]
const candidates=[[930,910],[900,945],[1000,1000],[1060,1030],[970,990],[890,1000],[1110,975]]
let selected
choose:for(const [x,y] of candidates){
 const p={x,y,level:0};if(!clear(world,p))continue
 const positions=[]
 for(let dx=-16;dx<=16;dx+=1.35)for(let dy=-16;dy<=16;dy+=1.35){
  const radius=Math.hypot(dx,dy),at={x:x+dx,y:y+dy,level:0}
  if(radius<9||radius>16||!clear(world,at)||!visible(world,p,at)||!traversable(scene,world,at,p,'walk'))continue
  positions.push({at,angle:Math.atan2(dy,dx),radius})
 }
 if(positions.length<120)continue
 positions.sort((a,b)=>a.angle-b.angle||a.radius-b.radius)
 selected=Array.from({length:120},(_,i)=>positions[Math.floor(i*positions.length/120)].at)
 Object.assign(player,p,{ammo:0,cool:0});break choose
}
assert.ok(selected?.length===120,'actual training scene has 120 distinct visible reachable positions')
readyActor(world,id)
const forms=['ordinary','fresh','limping','heavy','crawling','caller'],places=['resident','shopper',0,2,3]
for(const [i,at] of selected.entries()){
 const m={...at,hp:100,cool:0,sight:{yaw:Math.atan2(player.y-at.y,player.x-at.x),progress:{}},
  heard:{x:player.x,y:player.y,level:0,until:500,seq:0}}
 populate(world,m,places[Math.floor(i/6)%places.length]);m.form=forms[i%forms.length]
 if(i%10===0)m.arms=[15,0]
 if(m.form==='crawling'&&i%2===0)m.legs=[45,0]
 world.mobs.push(m)
}
const percentile=(v,p)=>{const a=[...v].sort((a,b)=>a-b);return a.length?Math.round(a[Math.max(0,Math.ceil(a.length*p)-1)]*100)/100:null}
for(const [label,pool] of [['old-ab',false],['pool-ab',true],['pool-ba',true],['old-ba',false]]){
 await playtest({world,port:5263,production:true},async({open})=>{
  const view=await open('moving-art-'+label,id,{query:'&tilePool='+(pool?'1':'0')}),page=view.page
  await page.bringToFront()
  await page.waitForFunction(()=>performance.getEntriesByName('rotline.infectedTiles').length>0)
  await view.wait((me,w)=>w.mobs.length===120,'120 live authoritative infected')
  const first=new Map(view.world.mobs.map(m=>[m.uid,{x:m.x,y:m.y}]))
  const startTick=view.world.t
  const initial=await page.evaluate(()=>{
   const stat=performance.getEntriesByName('rotline.infectedTiles').at(-1).detail
   performance.clearMeasures('rotline.draw');performance.clearMeasures('rotline.snapshot');performance.clearMeasures('rotline.visual')
   performance.clearMarks('rotline.infectedTiles')
   return stat
  })
  await view.wait((me,w)=>w.t>=startTick+80,'80 ticks actual moving crowd',15000)
  const current=view.world.mobs
  const moved=current.filter(m=>{const before=first.get(m.uid);return before&&Math.hypot(m.x-before.x,m.y-before.y)>.12}).length
  const sample=await page.evaluate(()=>{
   const draws=performance.getEntriesByName('rotline.draw').map(m=>({at:m.startTime,ms:m.duration}))
   const tiles=performance.getEntriesByName('rotline.infectedTiles').map(m=>m.detail)
   const gaps=draws.slice(1).map((m,i)=>m.at-draws[i].at)
   return {draws:draws.map(m=>m.ms),gaps,tiles}
  })
  const end=sample.tiles.at(-1),visible=sample.tiles.map(t=>t.drawn)
  assert.ok(end&&sample.draws.length>20,'actual presentation samples')
  const summary={label,pool,ticks:view.world.t-startTick,live:current.length,moved,playerHp:view.me.hp,
   frameCount:sample.draws.length,maxDrawn:Math.max(...visible),drawnP50:percentile(visible,.5),
   renderMs:{p50:percentile(sample.draws,.5),p95:percentile(sample.draws,.95),p99:percentile(sample.draws,.99),max:percentile(sample.draws,1)},
   frameGapMs:{p95:percentile(sample.gaps,.95),p99:percentile(sample.gaps,.99),max:percentile(sample.gaps,1)},
   cache:{capacity:end.capacity,cached:end.cached,createdTotal:end.created,missesTotal:end.misses,reusedTotal:end.reused,
    createdDuring:end.created-initial.created,missesDuring:end.misses-initial.misses,reusedDuring:end.reused-initial.reused}}
  console.log('ROTLINE_TILE_LIVE '+JSON.stringify(summary))
  assert.equal(current.length,120);assert.equal(moved,120,'all actual live actors moved in the measured interval')
  assert.equal(summary.maxDrawn,120,'all 120 visible native bodies actually drawn')
  assert.ok(view.me.hp>0,'alive player viewpoint, not game-over presentation')
  assert.ok(end.cached<=end.capacity)
  if(pool)assert.ok(end.created<=end.capacity,'active pool never allocates more than its capacity')
  await view.shot('infected-stress-'+label)
 })
}
