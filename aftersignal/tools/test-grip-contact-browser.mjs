import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {buildScene} from '../worldgen/loader.ts'
import {populate} from '../infected/origin.ts'
import {playtest} from './playtest.mjs'
// Same real prior wounded-limb training location and appearance, prepared
// saved previously achieved disabled limbs. No synthetic grasp or hit packet.
const world=district('training',buildScene('training')),ids=[randomUUID(),randomUUID()],id=ids[0]
const p=world.players[id]=spawnHero(world,'mechanic'),peer=world.players[ids[1]]=spawnHero(world,'mechanic',1)
Object.assign(p,{x:930,y:910,ammo:0,cool:0});p.motion.yaw=Math.PI
const m={x:928.1,y:910,hp:100,cool:0,level:0,form:'ordinary',stagger:world.t+240}
const spot=Array.from({length:16},(_,i)=>({x:p.x+Math.cos(i*Math.PI/8)*1.6,y:p.y+Math.sin(i*Math.PI/8)*1.6,level:p.level})).find(q=>clear(world,q)&&visible(world,p,q,false)&&visible(world,q,m)&&Math.hypot(q.x-m.x,q.y-m.y)>2.6)
assert(spot,'actual witness position');Object.assign(peer,spot,{ammo:0,cool:0});peer.motion.yaw=Math.atan2(m.y-peer.y,m.x-peer.x)
world.mobs=[];initialize(world);populate(world,m,'resident');Object.assign(m,{form:'crawling',appearanceForm:'ordinary',arms:[45,0],legs:[45,0]});world.mobs=[m]
const uid=m.uid,root=m.lootRoot,contents=world.store.roots[root].contents.slice();assert(uid&&root)
await playtest({world,port:5487,production:true},async({open,read})=>{
 const a=await open('q11-grip-target',ids[0]),b=await open('q11-grip-peer',ids[1]),views=[a,b]
 const mob=v=>v.world.mobs.find(z=>z.uid===uid),marks=v=>v.page.evaluate(uid=>performance.getEntriesByName('rotline.gripContact').map(e=>e.detail).filter(e=>e.uid===uid),uid)
 for(const v of views){await v.page.bringToFront();await v.page.mouse.move(900,400);for(let n=0;n<7;n++)await v.page.mouse.wheel(0,-100);await v.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled));}
 await a.page.bringToFront();await a.wait((_,w)=>w.players[ids[1]].online&&!!mob(a),'two actual profiles and same wounded infected')
 await a.shot('actual-q11-grip-before')
 await a.wait(()=>mob(a)?.grab?.locked===true&&mob(a)?.grab?.arm===1,'actual AI locks with authoritative working arm',22000)
 const locked=mob(a),target=locked.grab.target,view=views.find(v=>v.id===target),observer=views.find(v=>v!==view);assert(view&&observer)
 const lockTick=view.world.t,lockSave=read(),actualLock=lockSave.mobs.find(z=>z.uid===uid)?.grasp,pre=lockSave.players[target]
 assert(actualLock?.arm===1&&Number.isSafeInteger(actualLock.lockedAt),'actual saved locked grasp before resistance')
 const preHp=view.me.hp,preEnergy=view.me.energy,episodes=actor=>actor.body.map(z=>z.episode),bites=actor=>actor.vital.exposures.filter(z=>z.kind==='bite').length
 const preEpisodes=episodes(pre),preBites=bites(pre)
 await view.page.bringToFront();await view.page.keyboard.down('Space')
 let own,other,rotated,actualRelease
 try{
  await view.page.waitForFunction(uid=>performance.getEntriesByName('rotline.gripContact').some(e=>e.detail.uid===uid&&e.detail.arm===1),uid,{timeout:1500})
  own=(await marks(view)).at(-1);assert(own&&own.arm===1&&own.target===target&&own.afterGap<=own.beforeGap&&own.upper<=own.maxUpper+1e-8&&own.lower<=own.maxLower+1e-8&&own.planted)
  assert(own.beforeGap-own.afterGap>=2,'actual prior gap reduction '+JSON.stringify(own))
  await view.shot('actual-q11-grip-held')
  await observer.wait(()=>mob(observer)?.grab?.locked===true&&mob(observer)?.grab?.arm===1&&mob(observer)?.grab?.target===target,'actual peer observes same chosen arm',1200)
  await observer.shot('actual-q11-grip-peer')
  other=(await marks(observer)).at(-1)
  await view.page.keyboard.press('q');await view.page.waitForFunction(({uid,camera})=>performance.getEntriesByName('rotline.gripContact').some(e=>e.detail.uid===uid&&e.detail.camera!==camera),{uid,camera:own.camera},{timeout:1000})
  rotated=(await marks(view)).at(-1);assert(rotated&&rotated.camera!==own.camera&&rotated.afterGap<=rotated.beforeGap+.001)
  await view.shot('actual-q11-grip-rotated')
  await view.wait(()=>!mob(view)?.grab,'actual Space release',4500)
  actualRelease=read()
  const after=actualRelease.players[target],releaseBody=actualRelease.mobs.find(z=>z.uid===uid)
  // The actual AI strike can injure BEFORE beginGrasp. Retain the real
  // pre-Space health/episodes; only ongoing bleed may lower HP. A release
  // before the authoritative 40-tick bite deadline, with real resist
  // energy spent and no new episodes, distinguishes Space from timeout.
  console.log('ROTLINE_ACTUAL_Q11_GRIP_RELEASE '+JSON.stringify({lockedAt:actualLock.lockedAt,receivedLock:lockTick,savedReleaseTick:actualRelease.t,receivedRelease:view.world.t,preHp,afterHp:after.hp,preEnergy,afterEnergy:after.energy,preEpisodes,afterEpisodes:episodes(after),preBites,afterBites:bites(after),stillHeld:!!releaseBody?.grasp}))
  assert(releaseBody&&!releaseBody.grasp&&actualRelease.t-actualLock.lockedAt<40,'actual release strictly before bite deadline')
  // Existing stopped metabolism regenerates .45/tick before the .25
  // resistance debit; the saved release observes the actual last net .25,
  // not a fabricated cumulative gross-energy drop.
  assert(Math.abs(preEnergy-after.energy-.25)<.001,'actual positive net resistance debit with existing recovery')
  assert.deepEqual(episodes(after),preEpisodes,'no new wound episode during actual hold')
  assert.equal(bites(after),preBites,'no new bite exposure during actual hold')
  assert(after.hp<=preHp+.001&&after.hp>0,'only real HP loss, never fabricated healing')
 }finally{await view.page.keyboard.up('Space')}
 await observer.wait(()=>!mob(observer)?.grab,'peer sees real released grip')
 const releaseTick=view.world.t
 await view.wait((_,w)=>w.t>=releaseTick+2,'fresh actual release snapshot')
 assert(!(await marks(view)).some(e=>e.tick>=releaseTick+1),'no stale dynamic reach after release')
 const saved=read(),actual=saved.mobs.find(z=>z.uid===uid);assert(actual&&actual.appearanceForm==='ordinary'&&actual.lootRoot===root&&actual.arms[0]===45&&actual.legs[0]===45);assert.deepEqual(saved.store.roots[root].contents,contents)
 await view.shot('actual-q11-grip-released')
 console.log('ROTLINE_ACTUAL_Q11_GRIP '+JSON.stringify({uid,arm:1,target:target===id?'first':'peer',lockTick,releaseTick,actualPeer:true,own,other,rotated,energy:view.me.energy,hpBefore:preHp,hp:view.me.hp,energyBefore:preEnergy,actualLockedAt:actualLock.lockedAt,savedReleaseTick:actualRelease.t,sameRoot:true,actualRelease:true}))
})
