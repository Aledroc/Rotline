import assert from 'node:assert/strict'
import {policeOriginFixture,ids} from '../tests/police-origin-fixture.ts'
import {playtest} from './playtest.mjs'
import {distance} from '../worldgen/spatial.ts'
const f=policeOriginFixture(),{world,route,uid,group}=f
const bodyOf=s=>s.mobs.find(z=>z.uid===uid)
const noPrivate=s=>assert(s.population===undefined&&s.mobs.every(z=>z.populationGroup===undefined&&z.populationSlot===undefined&&z.lootRoot===undefined))
await playtest({world,production:true,port:5499,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const far=await open('q21-police-far',ids[0])
 await far.wait((p,w)=>distance(p,route.far)<.02&&w.players[ids[1]]?.online===false&&bodyOf(w)?.origin==='technician','actual prior reserve materialized by far native player only')
 const created=bodyOf(far.world),createdTick=far.world.t;assert(distance(created,route.point)<.015&&distance(far.me,created)>64);noPrivate(far.world)
 await far.wait(()=>{const s=read(),b=bodyOf(s);return b?.origin==='technician'&&s.population.groups[group.id].pending.length===0&&s.store.roots[b.lootRoot]?.unavailable},'actual durable one materialized police body')
 const saved=read(),root=bodyOf(saved).lootRoot,items=[...saved.store.roots[root].contents],definitions=items.map(id=>saved.store.items[id].definitionId)
 assert(definitions.includes('wear_09')&&definitions.some(d=>['tools_02','power_06','tools_06'].includes(d)));assert(saved.mobs.filter(z=>z.uid===uid).length===1)
 await far.shot('actual-q21-police-far-reserved-activation')
 const near=await open('q21-police-near-saved-profile',ids[1]);await near.wait((p,w)=>distance(p,route.near)<.02&&bodyOf(w)?.origin==='technician'&&w.players[ids[0]]?.online,'actual existing near profile joins same physical police room after materialization')
 await far.wait((_,w)=>w.players[ids[1]]?.online&&bodyOf(w)?.origin==='technician','actual peer sees same new role/UID')
 const page=near.page;await page.bringToFront();await page.mouse.move(640,350);for(let n=0;n<7;n++)await page.mouse.wheel(0,-100)
 await page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))
 await page.waitForFunction(id=>performance.getEntriesByName('rotline.infectedCone').some(e=>e.detail.ids.includes(id)),uid)
 await near.shot('actual-q21-police-new-technician-native')
 assert(bodyOf(near.world).origin==='technician'&&distance(near.me,bodyOf(near.world))>1.3);noPrivate(near.world)
 await Promise.all([far,near].map(v=>v.page.goto('about:blank')));await restart()
 const again=await open('q21-police-restart-near',ids[1]),peer=await open('q21-police-restart-far',ids[0])
 await again.wait((p,w)=>w.players[ids[0]]?.online&&bodyOf(w)?.origin==='technician'&&distance(p,route.near)<.02,'real restart same body and saved hero')
 await peer.wait((_,w)=>bodyOf(w)?.origin==='technician'&&w.players[ids[1]]?.online,'independent peer same post-restart role')
 const final=read(),same=bodyOf(final);assert.equal(same.uid,uid);assert.equal(same.lootRoot,root);assert.deepEqual(final.store.roots[root].contents,items);assert.deepEqual(final.population.groups[group.id].pending,[]);assert.equal(final.mobs.filter(z=>z.uid===uid).length,1)
 await again.page.bringToFront();await again.page.mouse.move(640,350);for(let n=0;n<7;n++)await again.page.mouse.wheel(0,-100)
 await again.page.waitForFunction(id=>performance.getEntriesByName('rotline.infectedCone').some(e=>e.detail.ids.includes(id)),uid)
 await again.shot('actual-q21-police-same-technician-after-restart')
 noPrivate(again.world);noPrivate(peer.world)
 console.log('ROTLINE_Q21_POLICE_ROLE_NATIVE '+JSON.stringify({region:world.region,plan:f.plan,zone:route.zone,kind:route.kind,point:route.point,draw:f.roll,actualActivationTick:createdTick,farDistance:distance(route.far,created),nearDistance:distance(route.near,created),uid,origin:created.origin,definitions,realNativeDraw:true,peer:true,restart:true,sameRoot:true,once:true}))
})
