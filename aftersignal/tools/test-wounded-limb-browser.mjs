import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {buildScene} from '../worldgen/loader.ts'
import {populate} from '../infected/origin.ts'
import {infectedRenderer} from '../infected/art.ts'
import {appearanceOf} from '../infected/appearance.ts'
import {playtest} from './playtest.mjs'

// Real training-world native combat. The saved stun holds one target while
// the real mouse targets individual limbs; no synthetic hit/grab packet.
const world=district('training',buildScene('training')),ids=[randomUUID(),randomUUID()],id=ids[0]
const p=world.players[id]=spawnHero(world,'mechanic')
Object.assign(p,{x:930,y:910,ammo:0,cool:0})
const mob={x:928.1,y:910,hp:100,cool:0,form:'ordinary',stagger:world.t+240}
const peer=world.players[ids[1]]=spawnHero(world,'mechanic',1)
const peerSpot=Array.from({length:16},(_,i)=>({x:p.x+Math.cos(i*Math.PI/8)*1.6,y:p.y+Math.sin(i*Math.PI/8)*1.6,level:p.level})).find(q=>clear(world,q)&&visible(world,p,q,false)&&Math.hypot(q.x-mob.x,q.y-mob.y)>2.6)
assert(peerSpot,'actual native witness position');Object.assign(peer,peerSpot,{ammo:0,cool:0})
world.mobs=[];initialize(world);populate(world,mob,'resident');mob.form='ordinary';world.mobs=[mob]
const uid=mob.uid,root=mob.lootRoot,origin=mob.origin,contents=world.store.roots[root].contents.slice()
assert(uid&&root)
await playtest({world,port:5487,production:true},async({open,read})=>{
 const captured=[],a=await open('limb-attacker',id,{beforeGoto:page=>page.on('websocket',socket=>socket.on('framesent',({payload})=>{const message=JSON.parse(payload.toString());if(message.key==='hit')captured.push(message)}))}),b=await open('limb-witness',ids[1])
 const page=a.page,kb=page.keyboard,k=35,art=infectedRenderer()
 const living=v=>v.world.mobs.find(z=>z.uid===uid)
 await page.bringToFront();await a.wait((_,w)=>w.players[ids[1]].online&&!!living(a),'actual two profiles and native target')
 assert.equal(appearanceOf(living(a)),'ordinary');assert.equal(living(a).origin,origin)
 await page.mouse.move(900,400)
 for(let i=0;i<7;i++)await page.mouse.wheel(0,-100)
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
 await a.shot('actual-limb-healthy')
 // Use actual rendered circles to find a point whose nearest normalized
 // hit part is the intended limb, then trusted native mouse input.
 async function click(zone){
  await a.wait(p=>!p.cool,'actual melee cooldown')
  const p=a.me,z=living(a);assert(z&&z.hp>0)
  assert(a.world.t<z.stagger,'actual saved stun must still keep precise target stationary')
  art.observe(a.world.mobs,a.world.t);const parts=art.parts(z,a.world.t,0),target=parts.find(v=>v.zone===zone)
  assert(target,'native hit zone '+zone)
  const candidates=[[target.x,target.y]]
  for(const ratio of [.2,.4,.6,.8])for(let i=0;i<16;i++){const t=i*Math.PI/8;candidates.push([target.x+Math.cos(t)*target.r*ratio,target.y+Math.sin(t)*target.r*ratio])}
  const picked=candidates.find(([x,y])=>{
   let best=Infinity,match
   for(const q of parts){const d=Math.hypot(x-q.x,y-q.y)/q.r;if(d<best&&d<1){best=d;match=q.zone}}
   return match===zone
  })
  assert(picked,'actual distinct visible hit zone '+zone)
  const x=640+k*(z.x-p.x+z.y-p.y+picked[0]),y=360+k*((z.x-p.x)-(z.y-p.y))/2+picked[1]*k
  await page.mouse.click(x,y)
 }
 await click('leftArm');await a.wait(()=>living(a)?.arms?.[0]>=34,'actual left arm hit')
 await click('leftArm');await a.wait(()=>living(a)?.arms?.[0]===45,'actual left arm disabled')
 assert.equal(living(a).arms[1],0);assert(living(a).hp>0)
 await a.shot('actual-limb-disabled-arm')
 await click('leftLeg');await a.wait(()=>living(a)?.legs?.[0]>=34,'actual left leg hit')
 await click('leftLeg');await a.wait(()=>living(a)?.form==='crawling','actual real fall and crawling posture')
 const injured=living(a)
 assert(injured.hp>0&&injured.arms[0]===45&&injured.legs[0]===45)
 assert.equal(appearanceOf(injured),'ordinary');assert.equal(injured.appearanceForm,'ordinary');assert.equal(injured.origin,origin)
 assert.deepEqual(captured.map(v=>v.hitZone),['leftArm','leftArm','leftLeg','leftLeg'])
 await b.wait(()=>living(b)?.uid===uid&&living(b).arms?.[0]===45&&living(b).legs?.[0]===45&&living(b).form==='crawling','peer sees actual same wounded crawling infected')
 await a.shot('actual-limb-disabled-leg-crawl')
 // Let the actual old stun expire. AI must approach and genuinely grasp
 // with its remaining working arm; no forced server/model edit.
 await a.wait(()=>living(a)?.grab?.locked,'actual working-arm infected locks a real grasp',22000)
 const target=living(a).grab.target
 assert(ids.includes(target));assert(living(a).arms[0]===45&&living(a).arms[1]===0)
 await a.wait(()=>read().mobs.find(z=>z.uid===uid)?.grasp?.arm===1,'actual persisted server chosen healthy right arm',1800)
 const grabView=target===id?a:b
 await grabView.page.bringToFront()
 if(grabView!==a){await grabView.page.mouse.move(900,400);for(let i=0;i<7;i++)await grabView.page.mouse.wheel(0,-100);await grabView.page.waitForTimeout(170)}
 await grabView.shot('actual-limb-working-arm-grasp')
 const saved=read(),actual=saved.mobs.find(z=>z.uid===uid)
 assert(actual&&actual.origin===origin&&actual.appearanceForm==='ordinary'&&actual.lootRoot===root)
 assert.deepEqual(saved.store.roots[root].contents,contents)
 console.log('ROTLINE_ACTUAL_WOUNDED_LIMBS '+JSON.stringify({uid,origin,appearance:actual.appearanceForm,leftArm:actual.arms[0],rightArm:actual.arms[1],leftLeg:actual.legs[0],rightLeg:actual.legs[1],form:actual.form,graspArm:1,graspTarget:target===id?'first':'peer',actualNativeHits:captured.map(v=>v.hitZone),sameLootRoot:true}))
})
