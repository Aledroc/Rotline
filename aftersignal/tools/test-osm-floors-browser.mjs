import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene(OSM[0].map.id),world=district(scene.map.header.id,scene),id=randomUUID();world.mobs=[]
const hospital=scene.map.plans.find(p=>p.level===0&&p.uses.some(u=>u.kind==='hospital'&&u.source!=='building'))
assert.ok(hospital)
const levels=[...new Set(scene.map.plans.filter(p=>p.building===hospital.building).map(p=>p.level))].sort((a,b)=>a-b)
assert.ok(levels.length>=3)
const floor=floorOf(scene,hospital),stairs=floor.fixtures.find(v=>v.link?.length>1&&clear(world,v.stand));assert.ok(stairs)
const p=world.players[id]=spawnHero(world,'medic',0);Object.assign(p,stairs.stand)
await playtest({world,port:5316,production:true},async({open})=>{
 const a=await open('osm-stairs',id);await a.page.bringToFront()
 for(const target of levels.slice(1)){
  const choices=await a.hold();await choices.filter({hasText:'Подняться'}).first().click();await a.wait(p=>p.level===target,'real floor '+target,12000)
  await a.shot('actual-hospital-floor-'+target)
 }
 const top=a.me.level,choices=await a.hold();await choices.filter({hasText:'Спуститься'}).first().click();await a.wait(p=>p.level===top-1,'descend from actual upper level')
 console.log('Actual prepared OSM hospital: real accessible staircase levels '+levels.join(',')+'; legacy source-level confidence unverified')
})
