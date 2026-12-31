import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {traversable} from '../worldgen/scene.ts'
import {populate,releaseStock} from '../infected/origin.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),a=randomUUID(),b=randomUUID()
const player=world.players[a]=spawnHero(world,'mechanic'),observer=world.players[b]=spawnHero(world,'mechanic')
const forms=['ordinary','fresh','limping','heavy','crawling','caller']
const candidates=[[930,910],[900,945],[1000,1000],[1060,1030],[970,990],[890,1000],[1110,975]]
// Camera angle zero: D=(+x,+y), A=(-x,-y), S=(+x,-y), W=(-x,+y).
const directions=[
 [1,1,['a'],['d']],[-1,-1,['d'],['a']],[1,-1,['w'],['s']],[-1,1,['s'],['w']],
 [3,-1,['a','w'],['d','s']],[-3,1,['d','s'],['a','w']],
 [1,-3,['d','w'],['a','s']],[-1,3,['a','s'],['d','w']]
]
let target,far,inward,outward,ground
choose:for(const [x,y] of candidates){
 const p={x,y,level:0},q={x:x+.9,y,level:0}
 if(!clear(world,p)||!clear(world,q)||!visible(world,p,q,false))continue
 const positions=[]
 for(let dx=-15;dx<=15;dx+=1.35)for(let dy=-15;dy<=15;dy+=1.35){
  const at={x:x+dx,y:y+dy,level:0}
  if(Math.hypot(dx,dy)>15||Math.hypot(dx,dy)<2.2||!clear(world,at)||!visible(world,p,at))continue
  positions.push(at)
 }
 if(positions.length<119)continue
 for(const [dx,dy,inside,outside] of directions){
  const len=Math.hypot(dx,dy),dir={x:dx/len,y:dy/len}
  const start={x:q.x+75*dir.x,y:q.y+75*dir.y,level:0}
  const end={x:q.x+62*dir.x,y:q.y+62*dir.y,level:0}
  if(!clear(world,start)||!clear(world,end)||!visible(world,start,q)||!visible(world,end,q)||!traversable(scene,world,start,end,'walk'))continue
  Object.assign(player,p,{ammo:0,cool:0});Object.assign(observer,start,{ammo:0,cool:0})
  target=q;far=start;inward=inside;outward=outside;ground=positions.slice(0,119);break choose
 }
}
assert.ok(target&&far&&ground,'training contains an open lane and a visible crowd')
readyActor(world,a);readyActor(world,b)
world.mobs=[]
for(const [i,at] of ground.entries()){
 const m={...at,hp:0,cool:0,sight:{yaw:i%8*Math.PI/4,progress:{}}}
 populate(world,m,'resident')
 m.form=forms[Math.floor(i/8)%6];m.origin=['resident','medical','technician','officer'][Math.floor(i/48)%4]
 m.arms=[i%3*15,0];m.legs=[0,i%4*10]
 releaseStock(world,m)
}
const live={...target,hp:1,cool:0,stagger:1000,sight:{yaw:1.75,progress:{}}}
populate(world,live,3);Object.assign(live,{form:'heavy',origin:'officer',arms:[18,45],legs:[0,14]})
world.mobs.push(live)
const uid=live.uid,root=live.lootRoot,has=(view)=>view.corpseVisuals?.some(v=>v.uid===uid)
await playtest({world,port:5274},async({open,read,restart})=>{
 const killer=await open('corpse-near',a),witness=await open('corpse-far',b)
 await killer.wait(()=>killer.corpseVisuals?.length===119,'119 visible original bodies before the last death')
 await killer.shot('corpses-119-before-death')
 await witness.page.waitForTimeout(500) // its real viewport command replaces initial 96m
 assert.equal(has(witness),false)
 assert.ok(killer.world.mobs.some(m=>m.uid===uid));assert.equal(has(killer),false)
 // Click in the real canvas, not an injected command. The only living mob is within melee reach.
 await killer.page.bringToFront()
 const me=killer.me,dx=target.x-me.x,dy=target.y-me.y
 await killer.page.mouse.click(640+21*(dx+dy),360+21*(dx-dy)/2-12)
 await killer.wait((p,w)=>!w.mobs.some(m=>m.uid===uid)&&has(killer),'confirmed death in play',12000)
 await killer.wait(()=>killer.corpseVisuals.length===120,'120 visible body limit')
 const original=killer.corpseVisuals.find(v=>v.uid===uid)
 assert.equal(original.form,'heavy');assert.equal(original.origin,'officer');assert.deepEqual(original.arms,[18,45])
 await killer.page.waitForTimeout(600)
 await killer.shot('corpses-120-settled')
 const sent=killer.corpseFrames
 await killer.page.waitForTimeout(500)
 assert.equal(killer.corpseFrames,sent,'settled unchanged scene should not repeat corpse packets')
 // A distant witness approaches using normal controls and retreats; the same
 // root must reappear with identical art, never a fake death animation.
 await witness.page.bringToFront()
 for(const k of inward)await witness.page.keyboard.down(k)
 await witness.wait(()=>has(witness),'approach and enter corpse view',12000)
 for(const k of inward)await witness.page.keyboard.up(k)
 assert.deepEqual(witness.corpseVisuals.find(v=>v.uid===uid),original)
 for(const k of outward)await witness.page.keyboard.down(k)
 await witness.wait(()=>!has(witness),'leave corpse view',12000)
 for(const k of outward)await witness.page.keyboard.up(k)
 for(const k of inward)await witness.page.keyboard.down(k)
 await witness.wait(()=>has(witness),'re-enter corpse view',12000)
 for(const k of inward)await witness.page.keyboard.up(k)
 assert.deepEqual(witness.corpseVisuals.find(v=>v.uid===uid),original)
 const deadline=performance.now()+8000
 while(!read().store.roots[root]?.infectedCorpse){
  assert.ok(performance.now()<deadline,'death never saved');await killer.page.waitForTimeout(80)
 }
 const saved=read().store.roots[root]
 assert.equal(saved.infectedCorpse.uid,uid);assert.equal(saved.unavailable,false);assert.equal(saved.contents.length,world.store.roots[root].contents.length)
 await killer.page.close();await witness.page.close();await restart()
 const back=await open('corpse-restored',a)
 await back.wait(()=>has(back),'same corpse after restart',12000)
 assert.deepEqual(back.corpseVisuals.find(v=>v.uid===uid),original)
 await back.shot('corpses-restored')
 console.log('120 bodies • actual death • distant re-entry • persisted original appearance')
})
