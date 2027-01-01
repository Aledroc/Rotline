import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {inflatePlan,type PackedPlan} from '../worldgen/plan-codec.ts'
import type {Landmark} from '../worldgen/scene.ts'
import {prepareBuilding,validationError,zoneAt} from '../interiors/layout.ts'
import {floorCoverage} from '../interiors/coverage.ts'
import {interiorPath,pass} from '../interiors/navigation.ts'
import {width,depth,enclosed,world} from '../interiors/geometry.ts'
import {CLINICAL_INTERIOR_VERSION,CONNECTED_INTERIOR_VERSION} from '../interiors/model.ts'
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
// Exact accepted V5 from main 6ca69ea, prior to any clinical changes.
const pinned:Record<string,string>={
 "osm/way/1056616220@0/0/0": "7c159ca82292a38f9cd976172e704f1d98dcd8fc1dd09fc4f09f22b81b172214",
 "osm/way/1057614986@0/0/0": "bbb9ef0e52462bfea22d7843b48354197e4864191a06c719714e87cbd66c6baa",
 "osm/way/1209337485@0/0/0": "17bfcc1f05e2503f0cd228390ea7c1b969850631c3748a55fcff105e0a906067",
 "osm/way/158670754@0/0/0": "2aec8f79315e52d9fdd148b9fc8ed0a8dd7ca5b0ef1d2bf3a4bd5acfb42547c9",
 "osm/way/246468131@0/0/0": "8139b5b6aa05f80da46f69910cf10b7fe634daa05c94a73348347264f8cda308",
 "osm/way/246468131@1/0/0": "40f37ac4ed342bb17d7ce056e80c834266adde71f7469cd1a9693106743b48b2",
 "osm/way/298497551@0/0/0": "c099d98f362d711b1cf92aee384fa6d9cbf10b9b9705989adf57d3cdabac4c4b",
 "osm/way/298497551@1/0/0": "c2694f79870f60e18088bc5d6bd616ad3b122df29a5265ff187fe6d510e1188b",
 "osm/way/298497551@2/0/0": "a864c72c075a5caa73bfed8e30c65da4e7a2d6d40ba103681b5ceb535684dcd7",
 "osm/way/298497551@3/0/0": "3bbf1adb7c02883ce4a9776a31469b4ceebd4e98d15bf3d5e8aaf535298ad849",
 "osm/way/331295231@0/0/0": "cb1e6b4dda8f06f6a2964fcf3f14568c01fa9caaeee86a90eace96a639edfb9e",
 "osm/way/345087537@0/0/0": "853839a067e8b99da277222308fb4769dde85db6844716dc73ddcf15728ec7c2",
 "osm/way/345087556@0/0/0": "fe4891ed50f8023ad2fa1bec2c509375d74fe79e85f39fcea11d120d12218e43",
 "osm/way/364643864@0/0/0": "4a3ed2a31834891c9712e3457c801e934868b6f35d5c8604f47cdd0663a1e204",
 "osm/way/364645400@0/0/0": "f57b8160c81abcb08048e53c5307ce64c02a4accdc928c102c58a71add3d07e3",
 "osm/way/364645400@1/0/0": "2de921f3011fe2be1a2722d5c24a6aa169e64ab16ae5517ffad1ecd5950ea3db",
 "osm/way/399316130@0/0/0": "b2cc39c8b6ed6aaf4973453ee0f6910a6d1849e5b7c867acdee5b04e998949ca",
 "osm/way/408831184@0/0/0": "b92f6c39f12f54f3cf3316ce1509853f40e25e66ee6aac8060a780aa5fba54b3",
 "osm/way/514867722@0/0/0": "86c9dd889bf56c95776dd80ca39cce7b27c07a8f61f50e1592b9685b3b58dd26"
}
const raw=JSON.parse(gunzipSync(readFileSync(new URL('../geo/city.json.gz',import.meta.url))).toString('utf8')).base
const packed:PackedPlan[]=raw.plans,places:Landmark[]=raw.places
const context={seed:raw.header.seed,home:raw.places[0].plan,clinic:raw.places[4].plan,case:raw.case,cot:raw.cot,spawn:raw.spawn,roles:new Map<string,string>(places.filter(s=>s.plan&&s.kind).map(s=>[s.plan!,s.kind!]))}
const families=new Set(packed.filter(p=>p.id in pinned).map(p=>p.building)),groups=Map.groupBy(packed.filter(p=>families.has(p.building)).map(inflatePlan),p=>p.building)

test('Actual hospital V6: clinical branches + physical cart doors, 19 exact V5 and 15 unchanged nonclinical V6 layouts',()=>{
 assert.equal(CLINICAL_INTERIOR_VERSION,6);assert.equal(CONNECTED_INTERIOR_VERSION,5)
 let clinical=0,unchanged=0,priorOrphan=0,newOrphan=0
 const kits=new Set<string>(),rooms=new Set<string>()
 for(const plans of groups.values()){
  const before=prepareBuilding(plans,{...context,interiorVersion:5}),after=prepareBuilding(plans,{...context,interiorVersion:6})
  for(const row of after){
   const id=row.plan.id,old=before.find(v=>v.plan.id===id)!.floor!,f=row.floor!
   assert.ok(f&&old,id+' actual valid complete floor');assert.equal(digest(old),pinned[id],id+' exact historic V5 physical state')
   if(row.plan.kind!=='hospital'){unchanged++;assert.equal(digest(f),digest(old),id+' unchanged V6 nonclinical');continue}
   clinical++;assert.equal(f.legacyFallback,undefined);assert.equal(f.simplified,false);assert.equal(f.attempt,0)
   assert.deepEqual(f.outline,old.outline,id+' exact real OSM footprint');assert.deepEqual(f.shaftIds,old.shaftIds,id+' original connected shafts')
   assert.equal(validationError(f,true),undefined,id+' actual full ordinary/medical cart door goal graph')
   const prior=floorCoverage(old),current=floorCoverage(f);priorOrphan+=prior.unreachable;newOrphan+=current.unreachable
   assert.deepEqual(current.pockets,[]);assert.equal(current.unreachable,0)
   const functional=(o:typeof f)=>o.zones.slice(1).reduce((n,z)=>n+width(z.bounds)*depth(z.bounds),0)
   assert.ok(functional(f)>functional(old)&&f.fixtures.length>=old.fixtures.length,id+' useful floor and furniture increased')
   assert.ok(f.fixtures.filter(v=>v.kind==='cot'&&v.role==='patient').length>=old.fixtures.filter(v=>v.kind==='cot'&&v.role==='patient').length,id+' physical patient beds not lost')
   const required:Record<string,string>={ward:'cot',exam:'couch',treatment:'trolley',medical:'pharmacy',post:'radio',sterile:'tray',bath:'sink',service:'maintenance',linen:'roll',reception:'till',waiting:'bench',break:'table'}
   const zones=f.zones.slice(1);kits.add(f.fixtures.map(v=>v.kind).join(','));rooms.add(zones.map(z=>z.kind).join(','))
   for(const [i,z] of zones.entries()){
    const kind=required[z.kind];assert.ok(kind&&f.fixtures.some(v=>v.room===z.id&&v.kind===kind),id+' real essential fixture '+z.kind)
    assert.ok(enclosed(f.outline,z.bounds,.104),id+' room inside actual shell');assert.ok(Math.max(width(z.bounds),depth(z.bounds))<=10,id+' no long false corridor rooms')
    for(const v of zones.slice(i+1)){const a=z.bounds,b=v.bounds;assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1e-6||Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)<=1e-6,id+' room intersection')}
    if(z.kind==='ward')assert.ok(z.door&&f.fixtures.some(v=>v.room===z.id&&v.kind==='cot'&&v.role==='patient'),id+' actual patient ward')
   }
   assert.ok(zones.filter(z=>z.kind==='ward').length>=3&&zones.some(z=>z.kind==='post')&&zones.some(z=>z.kind==='exam')&&zones.some(z=>z.kind==='linen')&&zones.some(z=>z.kind==='service'))
   for(const s of f.walls.filter(v=>v.kind==='door'||v.kind==='arch')){const a=f.goals.find(g=>g.id===s.id+'/-1'),b=f.goals.find(g=>g.id===s.id+'/1');assert.ok(a?.cart&&b?.cart&&pass(f,a.local,b.local,.45),id+' exact 1.2m passable clinical cart aperture')}
   // Prove previously inaccessible real centres: two are now actual role
   // furniture in a working room, use nearby explicitly traversable point
   // rather than claiming that a physical bed/exam fixture is walkable.
   const entry=f.goals.find(g=>g.type==='entry'||g.type==='landing')!
   for(const p of prior.pockets){
    const oldStart=old.goals.find(g=>g.type==='entry'||g.type==='landing')!
    assert.equal(interiorPath(old,world(old.frame,oldStart.local,old.level),world(old.frame,p.centre,old.level)),undefined,id+' v5 isolated centre')
    const q=pass(f,p.centre,p.centre)?p.centre:f.level===0?{x:p.centre.x,y:p.centre.y+.5}:{x:p.centre.x+.25,y:p.centre.y}
    assert.ok(pass(f,q,q),id+' former region physical point')
    assert.ok(interiorPath(f,world(f.frame,entry.local,f.level),world(f.frame,q,f.level)),id+' former region real walk path')
    if(q!==p.centre)assert.ok(['exam','ward'].includes(zoneAt(f,world(f.frame,q,f.level)).kind),id+' formerly empty region now purposeful real room')
   }
   console.log(id,prior.unreachable+'m² → '+current.unreachable+'m²; '+functional(old).toFixed(1)+'→'+functional(f).toFixed(1)+'m² functional; '+old.fixtures.length+'→'+f.fixtures.length+' objects; '+old.fixtures.filter(v=>v.kind==='cot').length+'→'+f.fixtures.filter(v=>v.kind==='cot').length+' beds')
  }
 }
 assert.equal(clinical,4);assert.equal(unchanged,15);assert.equal(priorOrphan,505.75);assert.equal(newOrphan,0);assert.ok(kits.size===4&&rooms.size>=3)
 console.log('Clinical actual 4 floors; 505.75m²→0 inaccessible; 19 historic v5 exact, 15 nonclinical exact; all real ward, service and medical fixtures/doors remain functional.')
})
