import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {roadPrototype,roadVehicleLabel} from '../worldgen/road-vehicle-state.ts'
import {roadCargoKey,roadCargoPoint,roadCargoRear} from '../inventory/road-cargo.ts'
import {verify} from '../inventory/ledger.ts'
import {naturalFleet} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Real packaged OSM Vaduz. All road prototypes use the normal district path.
const {world:w}=naturalFleet();w.mobs=[];const s=w.store
const crew=['sedan','hatchback','ambulance','boxtruck','flatbed'].map((kind,i)=>{const v=w.roadVehicles.find(v=>v.kind===kind);assert.ok(v);const id=randomUUID(),key=roadCargoKey(v),p=w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i);Object.assign(p,roadCargoRear(v));readyActor(w,id);assert.ok(roadCargoPoint(w,id,v));const item=grant(w,id,'salvage_11');return {v,id,key,item:item.id}})
const driver=randomUUID(),a=crew[2],d=w.players[driver]=spawnHero(w,'mechanic',6);Object.assign(d,roadDoorPoint(a.v,0));readyActor(w,driver)
const stableRoot=({lastCold,...r})=>r,oldVan=structuredClone(stableRoot(s.roots['van/trunk'])),snap=(save,key)=>save.store.roots[key].contents.slice()
await playtest({world:w,port:5376,production:true},async({open,read,restart})=>{
 const browsers=[]
 const wheel=async (p,selector)=>{await p.page.keyboard.press('v');const menu=p.page.locator('#quickWheel');await menu.waitFor();const button=menu.locator(`[data-quick="${selector}"][aria-disabled="false"]`);await button.waitFor();await button.click()}
 for(const row of crew){const p=await open('cargo-'+row.v.kind,row.id);browsers.push(p);await p.page.bringToFront();
  if(row.v.kind==='flatbed')await p.page.setViewportSize({width:800,height:600})
  await wheel(p,'cargo');await p.wait(()=>p.inventory?.contacts.some(c=>c.id===row.key&&c.vehicle),'correct private rear contact '+row.key);assert.ok(!p.inventory.contacts.some(c=>crew.some(o=>o!==row&&o.key===c.id)));const kit=p.page.locator('#kit');await kit.waitFor();const search=kit.locator(`[data-search="${row.key}"]`);await search.waitFor();await search.click();await p.wait((_,state)=>state.roadVehicles.find(v=>v.id===row.v.id)?.cargoOpen&&p.inventory?.roots.some(r=>r.id===row.key),'actual authorized opened cargo '+row.key)
  const root=p.inventory.roots.find(r=>r.id===row.key);assert.equal(root.capacityMl,roadPrototype(row.v.kind).cargoLitres*1000);assert.ok(!p.inventory.roots.some(r=>crew.some(o=>o!==row&&o.key===r.id)))
  await kit.locator(`#kitList [data-id="${row.item}"]`).dragTo(kit.locator(`#kitNearbyTabs [data-container="${row.key}"]`));await p.wait(()=>read().store.items[row.item]?.parent===row.key,'drag exact item into independent vehicle')
  await p.shot('cargo-'+row.v.kind+'-inventory');await p.page.keyboard.press('Escape');await kit.waitFor({state:'hidden'})
  // Native in-game geometry, two genuine angles. Existing closed models stay unchanged.
  for(let n=0;n<5;n++)await p.page.mouse.wheel(0,-110)
  await p.shot('cargo-'+row.v.kind+'-open-0');await p.page.keyboard.press('x');await p.shot('cargo-'+row.v.kind+'-open-1');await p.page.keyboard.press('x');await p.shot('cargo-'+row.v.kind+'-open-2');await p.page.keyboard.press('q');await p.page.keyboard.press('q')
 }
 // Verify a separate owner boards ambulance and immediately closes ONLY its cargo;
 // other vehicle roots remain open. No old van stock mutation or cross-beam access.
 const b=await open('cargo-driver',driver);await b.page.bringToFront();await b.page.locator('#use').filter({hasText:'Сесть за руль · '+roadVehicleLabel(a.v).toLocaleLowerCase('ru')}).waitFor();await b.page.keyboard.press('e');await b.wait((_,state)=>state.roadVehicles.find(v=>v.id===a.v.id)?.driver===driver&&!state.roadVehicles.find(v=>v.id===a.v.id)?.cargoOpen,'actual ambulance board closes own doors')
 await browsers[2].page.bringToFront();await browsers[2].page.keyboard.press('v');await browsers[2].page.locator('#quickWheel').waitFor();await browsers[2].wait((_,state)=>!state.roadVehicles.find(v=>v.id===a.v.id)?.cargoOpen&&browsers[2].inventory&&!browsers[2].inventory.roots.some(r=>r.id===a.key)&&!browsers[2].inventory.contacts.some(c=>c.id===a.key),'access removed from other peer after actual fresh V inventory subscription');await browsers[2].page.locator('#quickWheel [data-quick="cargo"][aria-disabled="true"]').waitFor();await browsers[2].page.keyboard.press('Escape');assert.ok(crew.filter(o=>o!==a).every(o=>b.world.roadVehicles.find(v=>v.id===o.v.id).cargoOpen))
 await b.page.bringToFront();await b.page.keyboard.press('e');await b.wait((_,state)=>!state.roadVehicles.find(v=>v.id===a.v.id)?.driver,'real exit before restart')
 // Manually close the box shutter via V; private inventory, exact saved stock and physical doors stay in sync.
 const box=crew[3],boxBrowser=browsers[3];await boxBrowser.page.bringToFront();await wheel(boxBrowser,'cargo-close');await boxBrowser.wait((_,state)=>!state.roadVehicles.find(v=>v.id===box.v.id)?.cargoOpen,'real shutter closed');await boxBrowser.shot('cargo-boxtruck-closed')
 const sources=Object.fromEntries(crew.map(row=>[row.key,snap(read(),row.key)]));assert.deepEqual(stableRoot(read().store.roots['van/trunk']),oldVan)
 await Promise.all([...browsers,b].map(v=>v.page.goto('about:blank')));await restart()
 const restored=await open('restored-cargo-box',box.id);await restored.page.bringToFront();await wheel(restored,'cargo');await restored.wait(()=>restored.inventory?.contacts.some(c=>c.id===box.key),'closed restarted bay available for inspection');await restored.page.locator('#kit [data-search="'+box.key+'"]').click();await restored.wait(()=>restored.inventory?.roots.some(r=>r.id===box.key),'reopening old finite cargo');assert.ok(verify(read().store));for(const row of crew)assert.deepEqual(snap(read(),row.key),sources[row.key]);await restored.shot('cargo-boxtruck-restored')
 console.log('Actual Vaduz five model cargo interfaces and physical open views, 800×600 flatbed, exact drag item IDs, vehicle-specific privacy, other peer closes only ambulance by boarding, manual box shutter, all five finite stock preserved after real server restart. No external Wispbyte or 64-player claim.')
})
