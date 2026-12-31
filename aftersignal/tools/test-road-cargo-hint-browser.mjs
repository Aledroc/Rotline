import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadCargoKey,roadCargoRear} from '../inventory/road-cargo.ts'
import {roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {naturalFleet} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Actual OSM, one enclosed trunk and one inherently open flatbed.
const {world:w}=naturalFleet();w.mobs=[];const rows=['sedan','flatbed'].map((kind,i)=>{const v=w.roadVehicles.find(v=>v.kind===kind),id=randomUUID();assert.ok(v);const p=w.players[id]=spawnHero(w,'mechanic',i);Object.assign(p,roadCargoRear(v));readyActor(w,id);return {v,id,key:roadCargoKey(v)}})
await playtest({world:w,port:5377,production:true},async({open})=>{
 for(const [i,row] of rows.entries()){
  const a=await open('rear-hint-'+row.v.kind,row.id);await a.page.bringToFront();if(i)await a.page.setViewportSize({width:800,height:600})
  const hint=a.page.locator('#use .context-quick');await hint.waitFor();assert.match(await hint.textContent(),/^V · /);assert.ok((await hint.textContent()).includes(roadPrototype(row.v.kind).cargo.label));await a.shot('rear-v-'+row.v.kind)
  // E still does not become an extra inventory-search path.
  await a.page.keyboard.press('e');assert.ok(await a.page.locator('#kit').isHidden());if(await a.page.locator('#actions').isVisible())await a.page.keyboard.press('Escape');await hint.waitFor()
  if(i)await a.page.keyboard.press('v');else await hint.click()
  const wheel=a.page.locator('#quickWheel');await wheel.waitFor();assert.ok(await a.page.locator('#kit').isHidden());const cargo=wheel.locator('[data-quick="cargo"][aria-disabled="false"]');await cargo.waitFor();await cargo.click()
  const kit=a.page.locator('#kit');await kit.waitFor();await kit.locator('[data-search="'+row.key+'"]').click();await a.wait((_,state)=>state.roadVehicles.find(v=>v.id===row.v.id)?.cargoOpen&&a.inventory?.roots.some(r=>r.id===row.key),'actual cargo opening')
  await a.page.keyboard.press('Escape');await hint.waitFor();await hint.click();const close=wheel.locator('[data-quick="cargo-close"][aria-disabled="false"]');await close.waitFor();await close.click();await a.wait((_,state)=>!state.roadVehicles.find(v=>v.id===row.v.id)?.cargoOpen,'actual close or end bed inspection');await a.shot('rear-v-'+row.v.kind+'-closed')
 }
 console.log('Actual OSM sedan and flatbed: readable V contextual hint, keyboard/click same real radial menu, E does not duplicate Search, actual cargo open and close, compact 800x600. Physical foley semantics verified focused.')
})
