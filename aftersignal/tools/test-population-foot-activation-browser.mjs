import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {populationFootActivationFixture} from '../tests/population-foot-activation-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
// A real native open training route, actual two online peers. The older
// capability is emulated only by omitting the new connection query on one
// otherwise current browser; the actual current renderer is never disabled.
const ids=[randomUUID(),randomUUID()],{world,route,group}=populationFootActivationFixture(ids),cell=group.id
const points=state=>state.population?.groups[cell],bodyOf=state=>state.mobs.find(m=>m.populationGroup===cell&&m.populationSlot===0)
const noPrivate=state=>assert(state.population===undefined&&state.mobs.every(m=>m.populationGroup===undefined&&m.populationSlot===undefined&&m.lootRoot===undefined&&m.remoteGoal===undefined))
await playtest({world,port:5502,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const nearURLs=[],near=await open('population-foot-near',ids[1],{beforeGoto:async page=>page.on('websocket',socket=>{const u=new URL(socket.url());if(u.pathname==='/play')nearURLs.push(u.searchParams.get('livingView'))})})
 assert.equal(nearURLs.at(-1),'1')
 const farURLs=[],far=await open('population-foot-legacy',ids[0],{beforeGoto:async page=>{
  page.on('websocket',socket=>{const u=new URL(socket.url());if(u.pathname==='/play')farURLs.push(u.searchParams.get('livingView'))})
  await page.addInitScript(()=>{const Native=WebSocket;window.WebSocket=class extends Native{constructor(url,...args){const target=new URL(String(url),location.href);if(target.pathname==='/play'&&sessionStorage.getItem('rotlineTestCurrentLivingView')!=='yes')target.searchParams.delete('livingView');super(target.toString(),...args)}}})
 }})
 assert.equal(farURLs.at(-1),null,'legacy-compatible actual connection omits new capability')
 const page=near.page,kb=page.keyboard
 await page.bringToFront();await near.wait((p,w)=>w.players[ids[0]].online&&w.mobs.length===0&&distance(p,route.near)<.15,'actual near and legacy far observer at same real open site')
 const t0=near.world.t;await near.wait((_,w)=>w.t>=t0+10&&w.mobs.length===0,'real close observer prevents pop-in')
 assert.deepEqual(points(read()).pending,[0]);assert.equal(bodyOf(read()),undefined);noPrivate(near.world);noPrivate(far.world)
 await near.shot('actual-population-near-visible-ground-empty')
 // Move the real observer away along the shared physical route. No mutable
 // save/actor placement changes once the real game starts.
 const before={x:near.me.x,y:near.me.y};await kb.down(route.dir.away)
 try{await near.wait(p=>distance(p,route.point)>=68,'actual trusted walk beyond offscreen margin',22000)}finally{await kb.up(route.dir.away)}
 const farDist=distance(near.me,route.point),actualAway=distance(near.me,before),t1=near.world.t
 await near.wait((p,w)=>w.t>=t1+10&&distance(p,route.point)>=66&&w.mobs.length===0,'actual old far observer still protects open ground beyond native margin')
 assert(actualAway>40&&farDist>=68);assert.deepEqual(points(read()).pending,[0]);assert.equal(bodyOf(read()),undefined)
 await near.shot('actual-population-legacy-far-blocks')
 // Real same-profile reconnection, this time no query alteration: server
 // must not retain old per-socket legacy mode, or trust arbitrary input.
 await far.page.evaluate(()=>sessionStorage.setItem('rotlineTestCurrentLivingView','yes'))
 const frames=far.frames;await far.page.reload();await far.page.locator('#enter').waitFor();await far.enter();await far.wait((_,w)=>far.frames>frames&&w.players[ids[1]].online,'actual current same-profile reconnect')
 assert.equal(farURLs.at(-1),'1')
 await near.page.bringToFront();await near.wait((p,w)=>w.mobs.length===1&&distance(p,w.mobs[0])>64&&distance(w.players[ids[0]],w.mobs[0])>64,'actual materialization only beyond both certified foot margins')
 const created=near.world.mobs[0],uid=created.uid,spawnTick=near.world.t,spawnDistances=[distance(near.me,created),distance(near.world.players[ids[0]],created)]
 await far.wait((_,w)=>w.mobs.length===1&&w.mobs[0].uid===uid,'second actual profile observes same public UID')
 noPrivate(near.world);noPrivate(far.world)
 await near.wait(()=>{const s=read(),b=bodyOf(s);return b?.uid===uid&&points(s).pending.length===0&&s.store.roots[b.lootRoot]?.unavailable},'actual durable one body/stock')
 const saved=read(),persisted=bodyOf(saved),root=persisted.lootRoot,items=[...saved.store.roots[root].contents]
 // Native maximum zoom-out, real camera rotation and real aim. The true
 // infected exists in state but remains outside the largest possible
 // living FOV (42m), not a hidden/teleported actor.
 await page.bringToFront();for(let n=0;n<5;n++)await page.mouse.wheel(0,100)
 await kb.press('q');await page.mouse.move(1100,360);await page.mouse.down({button:'right'})
 await page.waitForFunction(({uid})=>{const e=performance.getEntriesByName('rotline.infectedCone').at(-1)?.detail;return e&&e.aiming&&e.zoom<=11.01&&e.angle!==0&&!e.ids.includes(uid)},{uid},{timeout:5000})
 const invisible=await page.evaluate(()=>performance.getEntriesByName('rotline.infectedCone').at(-1).detail)
 assert(!invisible.ids.includes(uid));await near.shot('actual-population-created-offscreen-max-zoom-aim-rotation')
 await page.mouse.up({button:'right'});await kb.press('x')
 // Durable real restart after materialization, before ordinary gameplay
 // encounter. Keep both actual profiles/physical positions and exact root.
 await Promise.all([near,far].map(v=>v.page.goto('about:blank')));await restart()
 const again=await open('population-foot-reconnected-near',ids[1]),peer=await open('population-foot-reconnected-far',ids[0]),p=again.page,k=p.keyboard
 await p.bringToFront();await again.wait((me,w)=>w.players[ids[0]].online&&w.mobs.length===1&&w.mobs[0].uid===uid&&distance(me,w.mobs[0])>45,'actual same native pending individual after restart');await peer.wait((_,w)=>w.mobs.length===1&&w.mobs[0].uid===uid,'actual peer same restart identity')
 const durable=read(),same=bodyOf(durable);assert.equal(same.uid,uid);assert.equal(same.lootRoot,root);assert.deepEqual(durable.store.roots[root].contents,items);assert.deepEqual(points(durable).pending,[])
 // Real movement toward actual body, no synthetic draw/visibility or
 // mutation. The same individual becomes visible only after approach.
 const start={x:again.me.x,y:again.me.y},approachTick=again.world.t
 await k.down(route.dir.key)
 try{await p.waitForFunction(id=>performance.getEntriesByName('rotline.infectedCone').at(-1)?.detail?.ids.includes(id),uid,{timeout:22000})}finally{await k.up(route.dir.key)}
 const draw=await p.evaluate(()=>performance.getEntriesByName('rotline.infectedCone').at(-1).detail),encounter=again.world.mobs.find(m=>m.uid===uid),actualApproach=distance(start,again.me),seenDistance=distance(again.me,encounter)
 assert(draw.ids.includes(uid)&&seenDistance<=32.5&&actualApproach>15&&again.world.t>approachTick,'actual same body shown only after real approach')
 noPrivate(again.world);noPrivate(peer.world);await again.shot('actual-population-same-uid-encounter-after-restart')
 const final=read();assert.equal(bodyOf(final).lootRoot,root);assert.deepEqual(final.store.roots[root].contents,items);assert.equal(final.mobs.filter(m=>m.uid===uid).length,1)
 console.log('ROTLINE_Q04_ACTUAL_FOOT_POPULATION '+JSON.stringify({actualRegion:world.region,actualPoint:route.point,realAwayMeters:actualAway,legacyFarBlocked:true,currentReconnect:true,spawnTick,spawnDistances,uid,rootPreserved:true,actualZoom:invisible.zoom,actualAim:invisible.aiming,actualRotation:invisible.angle,notDrawnAtActivation:true,restart:true,actualApproachMeters:actualApproach,actualSeenDistance:seenDistance,peer:true,privateStateAbsent:true}))
})
