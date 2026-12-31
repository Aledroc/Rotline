import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {grant} from '../inventory/actors.ts'
import {issue} from '../inventory/ledger.ts'
import {readyActor} from '../inventory/state.ts'
import {planAt} from '../worldgen/scene.ts'
import {playtest} from './playtest.mjs'
let day=0
for(const [i,tick] of [(720-1100+1440)%1440*50,(60-1100+1440)%1440*50].entries()){
 const key='osm-47.141,9.521~map',scene=buildScene(key),world=district(key,scene),id=randomUUID();world.mobs=[]
 const actor=world.players[id]=spawnHero(world,'mechanic',0);world.t=tick;readyActor(world,id)
 const base=world.sites[0].outside
 let spot
 for(let r=1;r<5&&!spot;r++)for(let n=0;n<16;n++){const q={x:base.x+Math.cos(n*Math.PI/8)*r,y:base.y+Math.sin(n*Math.PI/8)*r,level:0};if(clear(world,q)&&!planAt(scene,q)){spot=q;break}}
 assert.ok(spot);Object.assign(actor,spot)
 const torch=grant(world,id,'power_13');const battery=issue(world.store,torch,'power_01');battery.charge=100;torch.charge=100
 await playtest({world,port:5374+i,production:true},async({open,read})=>{
  const v=await open('daylight',id);await v.wait((p,w)=>w.geo?.id===key,'mapped')
  const measure=()=>v.page.evaluate(()=>{const c=document.querySelector('canvas'),g=c.getContext('2d'),d=g.getImageData(c.width/2-35,c.height/2+12,70,30).data;let n=0;for(let i=0;i<d.length;i+=4)n+=(d[i]+d[i+1]+d[i+2])/3;return n/(d.length/4)})
  await v.page.waitForTimeout(600)
  const before=await measure();await v.shot(i?'night-without-light':'midday')
  if(!i){day=before;return}
  assert.ok(before<day*.8,'world actually darkens at night')
  await v.page.keyboard.press('f');await v.wait(p=>p.light,'physical lamp turned on')
  await v.page.waitForTimeout(400);const lit=await measure();await v.shot('night-real-lamp')
  assert.ok(lit>before+8,'real portable light relieves darkness')
  assert.ok(read().store.items[battery.id].charge<100)
  await v.page.keyboard.press('f');await v.wait(p=>!p.light,'physical lamp turned off')
  console.log('DAYLIGHT_RENDER',JSON.stringify({day,night:before,lit}))
 })
}
