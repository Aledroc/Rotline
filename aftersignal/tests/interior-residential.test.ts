import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {inflatePlan,type PackedPlan} from '../worldgen/plan-codec.ts'
import type {Landmark} from '../worldgen/scene.ts'
import {prepareBuilding,validationError} from '../interiors/layout.ts'
import {enclosed,depth,width,world} from '../interiors/geometry.ts'
import {floorCoverage} from '../interiors/coverage.ts'
import {interiorPath,pass} from '../interiors/navigation.ts'
import {segmentDistance2} from '../worldgen/shape.ts'
import {INTERIOR_VERSION,COMPACT_INTERIOR_VERSION,type InteriorVersion,type Interior} from '../interiors/model.ts'

const original:Record<1|2|3,Record<string,string>>={
 "1": {
  "osm/way/1056616220@0/0/0": "4950389f00dd9db422ffdc93f2e89b40ff59dec56f66903f78f3d994dfc38472",
  "osm/way/1057614986@0/0/0": "a74fe2f6b60c22e2ff8cf6d87d7b45f4925c870442361c99d617a9c957d26baa",
  "osm/way/1209337485@0/0/0": "21809756d355e7e4e5bc4aae553b7d2ac48e5feddc83edd022bc223c3c8b305e",
  "osm/way/246468131@0/0/0": "3f09064d8ae61d1d40094bcbc417a433ddda0835617f0807b33de21a78124f1b",
  "osm/way/246468131@1/0/0": "f5a6c4215ac5a3eb96bf9a8e5d4d73915cb66744d6db2141cb0dc9dfc3891137",
  "osm/way/298497551@0/0/0": "aa3450be802cfe2547b0733c06c9fafa7f7158737cf03e22e47ec4401601ab43",
  "osm/way/298497551@1/0/0": "710e1bbb6232cd97461d4fb943d47f9fa027f2379c362485976baa1acbe1c0e0",
  "osm/way/298497551@2/0/0": "1e19a0b6ac6a02bf209912820d569dfc6266ab583926d3e719587fb9ed12af9e",
  "osm/way/298497551@3/0/0": "d3bcaab92bac5b8cb8c18f95f7f5d7f96a464f108cb9e197395bc2073fdd2575",
  "osm/way/331295231@0/0/0": "23888249b3a0de85b08c208fdcebf861bb6832dc35d5ec5895a6f07e985bb85f",
  "osm/way/364643864@0/0/0": "9150d27f83b30fdc446e3f3c2739d14d6423755f0d836ba916c6de2733242fc8"
 },
 "2": {
  "osm/way/1056616220@0/0/0": "cf148011727a24aa0707a0f8d8cd12cf87799801fe505ed3acd4f3c866f07fc7",
  "osm/way/1057614986@0/0/0": "61fd05a8f80641ce42af83b00bb92d2dd0874236fc8978a0099a44349ef1200c",
  "osm/way/1209337485@0/0/0": "06452a6fc30b11519c0baf37a11164610fcb620e7195eb6c0521aef878e88c0f",
  "osm/way/246468131@0/0/0": "af61eb400c88cdf13f7f9c20b102f746903d63a3709a18d26da9a671018a9c3f",
  "osm/way/246468131@1/0/0": "a143971a39bf8e2306b64b0ca3489ba64fbd841089653d05acd94d160fb78b2a",
  "osm/way/298497551@0/0/0": "aa3450be802cfe2547b0733c06c9fafa7f7158737cf03e22e47ec4401601ab43",
  "osm/way/298497551@1/0/0": "710e1bbb6232cd97461d4fb943d47f9fa027f2379c362485976baa1acbe1c0e0",
  "osm/way/298497551@2/0/0": "1e19a0b6ac6a02bf209912820d569dfc6266ab583926d3e719587fb9ed12af9e",
  "osm/way/298497551@3/0/0": "d3bcaab92bac5b8cb8c18f95f7f5d7f96a464f108cb9e197395bc2073fdd2575",
  "osm/way/331295231@0/0/0": "f9c25e7fd28bfe852ee827aecbd98d14c60c08b707fcd5adb9159f9af8a13be5",
  "osm/way/364643864@0/0/0": "c50fd9043667d7a64b887172e2cdea1521a644128fcda50cf0a89343eac2ca14"
 },
 "3": {
  "osm/way/1056616220@0/0/0": "58d9e7ff447430085b045027f9cf7adff02ea18267a802c5578274ab4119481e",
  "osm/way/1057614986@0/0/0": "bbb9ef0e52462bfea22d7843b48354197e4864191a06c719714e87cbd66c6baa",
  "osm/way/1209337485@0/0/0": "7bc7ced3ff2759384c0a7953db01bcc6509e7b1a2c1c4a18b1c510bcffde3124",
  "osm/way/246468131@0/0/0": "58028a7751673723a0d8fbb913ec9222d723c23cd4a87fd0ec71c9a9d5769e57",
  "osm/way/246468131@1/0/0": "b7baea75d2aceb388174d4f17f2627d4dd3ca08c8734f3f3a38b79e243c11c56",
  "osm/way/298497551@0/0/0": "c099d98f362d711b1cf92aee384fa6d9cbf10b9b9705989adf57d3cdabac4c4b",
  "osm/way/298497551@1/0/0": "c2694f79870f60e18088bc5d6bd616ad3b122df29a5265ff187fe6d510e1188b",
  "osm/way/298497551@2/0/0": "a864c72c075a5caa73bfed8e30c65da4e7a2d6d40ba103681b5ceb535684dcd7",
  "osm/way/298497551@3/0/0": "3bbf1adb7c02883ce4a9776a31469b4ceebd4e98d15bf3d5e8aaf535298ad849",
  "osm/way/331295231@0/0/0": "0e7f5a777f1b77ae8a515ea9f0d1831771d96979164eb1e7e6a4926763e0a154",
  "osm/way/364643864@0/0/0": "4a3ed2a31834891c9712e3457c801e934868b6f35d5c8604f47cdd0663a1e204"
 }
}
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
const raw=JSON.parse(gunzipSync(readFileSync(new URL('../geo/city.json.gz',import.meta.url))).toString('utf8')).base
const packed:PackedPlan[]=raw.plans
const keys=Object.keys(original[3]),families=new Set(packed.filter(p=>keys.includes(p.id)).map(p=>p.building))
const groups=Map.groupBy(packed.filter(p=>families.has(p.building)).map(inflatePlan),p=>p.building)
const places:Landmark[]=raw.places
const context={seed:raw.header.seed,home:raw.places[0].plan,clinic:raw.places[4].plan,case:raw.case,cot:raw.cot,spawn:raw.spawn,
 roles:new Map<string,string>(places.filter(s=>s.plan&&s.kind).map(s=>[s.plan!,s.kind!]))}
const floorArea=(f:Interior)=>f.zones.slice(1).reduce((n,z)=>n+width(z.bounds)*depth(z.bounds),0)
test('OSM v4: compact residential zones, actual wings, accessible role furniture; v1/v2/v3 preserve all eleven complete layouts',()=>{
 assert.equal(COMPACT_INTERIOR_VERSION,4)
 const generated=new Map()
 for(const version of [1,2,3,4] as InteriorVersion[]){
  const rows=[...groups.values()].flatMap(plans=>prepareBuilding(plans,{...context,interiorVersion:version}))
  generated.set(version,new Map(rows.map(r=>[r.plan.id,r])))
  assert.equal(rows.length,11)
  for(const r of rows){
   const f=r.floor!
   assert.ok(f,r.plan.id);assert.equal(validationError(f),undefined,r.plan.id)
   if(version!==4)assert.equal(digest(f),original[version][r.plan.id],version+' / '+r.plan.id)
  }
 }
 const old=generated.get(3),current=generated.get(4)
 for(const id of keys){
  const before=old.get(id),after=current.get(id),f=after.floor as Interior
  if(!['house','detached'].includes(after.plan.kind)){assert.equal(digest(f),digest(before.floor),id+' unchanged public/relevant layout');continue}
  assert.equal(f.legacyFallback,undefined,id);assert.ok(f.fixtures.length>=before.floor.fixtures.length,id+' furniture');assert.equal(f.simplified,false)
  assert.ok(floorArea(f)>floorArea(before.floor),id+' functional coverage')
  const rooms=f.zones.slice(1)
  for(const [i,z] of rooms.entries()){
   assert.ok(enclosed(f.outline,z.bounds,.104),id+' inside imported shape')
   for(const v of rooms.slice(i+1)){
    const a=z.bounds,b=v.bounds
    assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1e-6||Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)<=1e-6,id+' room intersection')
   }
   if(z.kind==='bedroom'){
    assert.ok(z.door&&!z.open,id+' private bedroom')
    assert.ok(Math.max(width(z.bounds),depth(z.bounds))/Math.min(width(z.bounds),depth(z.bounds))<1.6,id+' compact bedroom')
    assert.ok(f.fixtures.some(v=>v.kind==='cot'&&v.room===z.id),id+' bed')
   }
   if(z.kind==='bath')assert.ok(z.door&&f.fixtures.some(v=>v.room===z.id&&v.kind==='sink'),id+' private bathroom')
   if(z.kind==='kitchen')assert.ok(f.fixtures.some(v=>v.room===z.id&&v.kind==='table'),id+' functional kitchen')
  }
  for(const w of f.walls){
   if(w.facadeJamb||w.kind!=='inside')continue
   for(const e of f.facade??after.plan.walls)if(e.kind==='window'||e.kind==='door'||e.kind==='arch')
    assert.ok(segmentDistance2(w.a,w.b,e.a,e.b)>=.145**2-1e-8,id+' aperture intersection')
  }
 }
 const small=current.get('osm/way/1056616220@0/0/0'),big=current.get('osm/way/1209337485@0/0/0')
 for(const [r,max] of [[small,.50],[big,.42]]){
  const f=r.floor as Interior
  assert.ok(1-floorArea(f)/r.plan.area<max)
  const living=f.zones.find(z=>z.kind==='living')!
  assert.ok(living?.open&&f.fixtures.some(v=>v.kind==='couch'&&v.room===living.id)&&f.fixtures.some(v=>v.kind==='table'&&v.room===living.id),'explicit accessible living area')
  const ratio=1-floorArea(f)/r.plan.area
  console.log(r.plan.id, 'residual '+(ratio*100).toFixed(1)+'%', f.zones.length+' zones',f.fixtures.length+' fixtures')
 }
 const wing=small.floor as Interior
 assert.ok(wing.zones.some(z=>z.kind==='bath'&&z.bounds.left<4&&z.bounds.bottom>7))
 assert.ok(wing.fixtures.some(v=>v.bounds.left<1&&v.bounds.bottom>7&&v.bounds.top<14),'old empty left wing has actual furniture')
 const floors=['@0/0/0','@1/0/0'].map(suffix=>current.get('osm/way/246468131'+suffix).floor as Interior)
 assert.ok(floors.every(f=>f.fixtures.some(v=>v.kind==='steps'&&v.link?.length===2)),'both storeys keep the same stair')
})

// Pinned exact v4 complete layout fingerprints from main before v5. Includes two real multi-floor homes and all four hospital floors.
const originalV4:Record<string,string>={
 "osm/way/1056616220@0/0/0": "bdfd64e3970b11709a88b23c74742861d9a730cc20efa621e0548c4cf9080dd0",
 "osm/way/1057614986@0/0/0": "bbb9ef0e52462bfea22d7843b48354197e4864191a06c719714e87cbd66c6baa",
 "osm/way/1209337485@0/0/0": "882f3151f5d3214e15c1e887fb56a5e91411eac624502dea4740924273adc3ff",
 "osm/way/158670754@0/0/0": "9e57a2d5422ded8b507c4824d788d8925ea358c19f024820c82cda2b6cec2e8c",
 "osm/way/246468131@0/0/0": "f8ae09e28c9d2d4d798037fe0419342e97ed55596189c6f807b72fccb02a5246",
 "osm/way/246468131@1/0/0": "32a8ebaba68b08c48bccf633c96feb690a689623138c6e2597c5cdbeceacd386",
 "osm/way/298497551@0/0/0": "c099d98f362d711b1cf92aee384fa6d9cbf10b9b9705989adf57d3cdabac4c4b",
 "osm/way/298497551@1/0/0": "c2694f79870f60e18088bc5d6bd616ad3b122df29a5265ff187fe6d510e1188b",
 "osm/way/298497551@2/0/0": "a864c72c075a5caa73bfed8e30c65da4e7a2d6d40ba103681b5ceb535684dcd7",
 "osm/way/298497551@3/0/0": "3bbf1adb7c02883ce4a9776a31469b4ceebd4e98d15bf3d5e8aaf535298ad849",
 "osm/way/331295231@0/0/0": "66c314ebe946d760b68883cbe6606e74c6904a911c4e446877a7026f6c8b3eb2",
 "osm/way/345087537@0/0/0": "87d644e64d4f3ac427386ee45a7bd9c9167f785be6dbcc6c3cea795f220b0a88",
 "osm/way/345087556@0/0/0": "7f7bb4d4567336cf78f52af917ad922a5edc1335d2292db0cbb4deec7850b38e",
 "osm/way/364643864@0/0/0": "4a3ed2a31834891c9712e3457c801e934868b6f35d5c8604f47cdd0663a1e204",
 "osm/way/364645400@0/0/0": "f9e2166d5805750632d6682a654a6a2fd797723c6fa64a533506e87121d9bc3c",
 "osm/way/364645400@1/0/0": "666d76087a66b44295581d13297670c1d51200e1e99aa8cfc05b6af8495c8480",
 "osm/way/399316130@0/0/0": "572a9e998842d7e6555ba177d30c64ad22ab87663ff84a6157a92b3b6f59b0f1",
 "osm/way/408831184@0/0/0": "35d7f6ffda1f27e903d1b76d140ace0863c262419f7962e37900e28d16c21956",
 "osm/way/514867722@0/0/0": "87ad20e7025f73325c58fe75b5526ba83c1b75ff8795e6adb6aed2d1e2d64fc4"
}

test('OSM v5: actual residential floor connectivity and role variety, v4 exact and public layouts untouched',()=>{
 assert.equal(INTERIOR_VERSION,5)
 const families=new Set(packed.filter(p=>p.id in originalV4).map(p=>p.building))
 const layouts=Map.groupBy(packed.filter(p=>families.has(p.building)).map(inflatePlan),p=>p.building)
 let publicCount=0,domesticCount=0,oldFloors=0,oldOrphan=0,newOrphan=0,smallResidual=0
 const signatures=new Set<string>(),fixtures=new Set<string>(),fixedCentres=['osm/way/158670754@0/0/0','osm/way/345087556@0/0/0']
 for(const plans of layouts.values()){
  const prior=prepareBuilding(plans,{...context,interiorVersion:4}),current=prepareBuilding(plans,{...context,interiorVersion:5})
  for(const row of current){
   const id=row.plan.id,old=prior.find(v=>v.plan.id===id)!.floor!,f=row.floor!
   assert.ok(old&&f,id+' actual complete floor');assert.equal(digest(old),originalV4[id],id+' exact v4 geometry, fixtures, bindings, IDs')
   assert.equal(validationError(f),undefined,id+' actual reachable goals/doors')
   if(!['house','detached'].includes(row.plan.kind)){publicCount++;assert.equal(digest(f),digest(old),id+' unchanged public');continue}
   domesticCount++;assert.equal(f.legacyFallback,undefined,id+' no fallback');assert.equal(f.simplified,false,id+' no simplified floor')
   assert.deepEqual(f.outline,old.outline,id+' exact imported polygon')
   const before=floorCoverage(old),after=floorCoverage(f)
   if(before.pockets.length)oldFloors++
   oldOrphan+=before.pockets.reduce((n,v)=>n+v.area,0);newOrphan+=after.pockets.reduce((n,v)=>n+v.area,0);smallResidual+=after.unreachable
   assert.deepEqual(after.pockets,[],id+' no large inaccessible standable pocket')
   const rooms=f.zones.slice(1);signatures.add(rooms.map(v=>v.kind).join(','));fixtures.add(f.fixtures.map(v=>v.kind).join(','))
   for(const [i,z] of rooms.entries()){
    assert.ok(enclosed(f.outline,z.bounds,.104),id+' zone inside imported shell')
    for(const v of rooms.slice(i+1)){
     const a=z.bounds,b=v.bounds
     assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1e-6||Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)<=1e-6,id+' physical room intersection')
    }
    if(z.kind==='bedroom')assert.ok(z.door&&!z.open&&f.fixtures.some(v=>v.kind==='cot'&&v.room===z.id),id+' functional private bed')
    if(z.kind==='bath')assert.ok(z.door&&f.fixtures.some(v=>v.kind==='sink'&&v.room===z.id),id+' functional private bath')
    if(z.kind==='kitchen')assert.ok(f.fixtures.some(v=>v.kind==='table'&&v.room===z.id),id+' functional kitchen')
   }
   assert.ok(['bedroom','bath','kitchen'].every(k=>rooms.some(z=>z.kind===k)),id+' basic functional rooms')
   if(fixedCentres.includes(id)){
    const goal=f.goals.find(g=>g.type==='entry')!,q=before.pockets[0].centre
    assert.ok(!interiorPath(old,world(old.frame,old.goals.find(g=>g.type==='entry')!.local,old.level),world(old.frame,q,old.level)),id+' prior real orphan centre inaccessible')
    assert.ok(pass(f,q,q),id+' repaired physical floor is itself traversable')
    const path=interiorPath(f,world(f.frame,goal.local,f.level),world(f.frame,q,f.level))
    assert.ok(path&&path.length>1,id+' exact old pocket centre now physically reachable')
   }
   if(id==='osm/way/158670754@0/0/0')assert.ok(['couch','table','chair'].every(k=>f.fixtures.some(v=>v.kind===k&&v.room===f.zones[0].id)),'compact 121m² real living room, not empty hall')
   console.log(id, 'old pockets '+before.pockets.map(p=>p.area).join('+')+' m² → '+after.pockets.length+' sizeable; residual '+after.unreachable+' m²; '+f.zones.length+' zones; '+f.fixtures.length+' fixtures')
  }
 }
 assert.equal(publicCount,6);assert.equal(domesticCount,13);assert.equal(oldFloors,6);assert.ok(oldOrphan>25);assert.equal(newOrphan,0)
 assert.ok(signatures.size>=8&&fixtures.size>=10,'varied actual domestic role mix and furniture, not recolor')
 console.log('13 domestic + 6 public; '+oldFloors+' formerly orphaned floors, '+oldOrphan+' m² → '+newOrphan+' m² meaningful pockets; '+smallResidual+' m² isolated sub-threshold raster residue; '+signatures.size+' room / '+fixtures.size+' fixture signatures; 19 v4 hashes unchanged')
})
