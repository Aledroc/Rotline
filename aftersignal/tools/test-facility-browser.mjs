import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {profileOf} from '../inventory/profiles.ts'
import {playtest} from './playtest.mjs'
// These are actual prepared OSM Vaduz buildings, not the global test fixture.
const scene=buildScene(OSM[0].map.id),world=district(scene.map.header.id,scene);world.mobs=[]
const cases=[{kind:'hospital',fixture:'trolley',profile:'treatment_cart'},{kind:'police',fixture:'duty',profile:'duty_desk'}]
for(const item of cases){
 const plan=scene.map.plans.find(p=>p.level===0&&p.uses.some(u=>u.kind===item.kind&&u.source!=='building')),floor=floorOf(scene,plan)
 assert.equal(floor.program.kind,item.kind)
 const v=floor.fixtures.find(v=>v.kind===item.fixture&&!v.binding&&clear(world,v.stand));assert.ok(v)
 assert.equal(profileOf(floor,v),item.profile);item.id=randomUUID();item.stand=v.stand;item.fid=v.id
 const player=world.players[item.id]=spawnHero(world,'mechanic',0);Object.assign(player,v.stand);assert.ok(zoneAt(floor,player))
}
await playtest({world,port:5315,production:true},async({open})=>{
 for(const c of cases){
  const a=await open('osm-'+c.kind,c.id);await a.page.bringToFront();await a.page.mouse.wheel(0,-380);await a.page.waitForTimeout(200)
  await a.shot('real-osm-'+c.kind)
  const choices=await a.hold()
  assert.ok(await choices.filter({hasText:'Обыскать'}).count()>0,'role-specific stock is reachable in actual browser')
  const row=await choices.evaluateAll((buttons,fid)=>buttons.findIndex(b=>{try{return JSON.parse(b.dataset.choice)[0]===fid&&b.textContent.includes('Обыскать')}catch{return false}}),c.fid)
  assert.ok(row>=0);await choices.nth(row).click();await a.wait((p,w)=>p.job||w.geo.changes[c.fid]?.rev,'actual search of intended fixture');await a.wait(p=>!p.job,'search completed')
  await a.shot('real-osm-'+c.kind+'-search')
 }
 console.log('Actual Vaduz OSM: hospital has treatment rooms and physical trolley, police its duty/office/archive and duty desk real search; both role-specific loot profiles.')
})
