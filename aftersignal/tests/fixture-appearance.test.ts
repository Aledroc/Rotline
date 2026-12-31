import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {floorOf} from '../interiors/layout.ts'
import {furnitureLook} from '../interiors/fixture-look.ts'
import {profileOf} from '../inventory/profiles.ts'
import {decodeTiles,encodeTiles,nextTiles,receiveTiles,streamState} from '../worldgen/sync.ts'

const hashes:Record<string,string>={
 '1056616220':'58d9e7ff447430085b045027f9cf7adff02ea18267a802c5578274ab4119481e',
 '1209337485':'b3b5c7a61e06802fa352d00de3d08f5d64b2cf8c110b8f09e385d724749b4572',
 '1057614986':'bbb9ef0e52462bfea22d7843b48354197e4864191a06c719714e87cbd66c6baa',
 '364643864':'cce9594d07f5024fef51c5945b0b4806301922e98873eaf4998397a7494d35bd',
 '399332644':'018a26c8d5d02143e0aa5f05f72b00087ea7c0569033764ae595f4b36f497948',
 '408835086':'5f1d240dff086fdc705c4e8e544ec6133b4d1800af01bbee456d71f85415cb64'}
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
test('Furniture appearance: same real room purpose has different stable original construction, no physical or stock mutation',()=>{
 const scene=buildScene(OSM[0].map.id),floors=Object.keys(hashes).map(n=>floorOf(scene,scene.plans.get('osm/way/'+n+'@0/0/0')!)!)
 const appearances=new Set<string>()
 for(const [i,f] of floors.entries()){
  const before=digest(f),profiles=f.fixtures.map(v=>profileOf(f,v));assert.equal(before,Object.values(hashes)[i],'v3 final physical hash')
  const shuffled=JSON.parse(JSON.stringify(f)) as typeof f;shuffled.fixtures.reverse()
  for(const v of f.fixtures){
   const appearance=furnitureLook(f,v);appearances.add(appearance.shape)
   assert.equal(furnitureLook(f,v),appearance,'cached object');assert.deepEqual(furnitureLook(shuffled,shuffled.fixtures.find(x=>x.id===v.id)!),appearance,'stable IDs independent of fixture iteration order')
  }
  assert.equal(digest(f),before);assert.deepEqual(f.fixtures.map(v=>profileOf(f,v)),profiles)
 }
 const byId=(n:string)=>floorOf(scene,scene.plans.get('osm/way/'+n+'@0/0/0')!)!
 const home=byId('1056616220'),big=byId('1209337485'),shop=byId('1057614986'),laundry=byId('364643864')
 const homeChair=home.fixtures.filter(v=>v.kind==='chair'&&v.room===home.zones[0].id).map(v=>furnitureLook(home,v).shape)
 assert.equal(new Set(homeChair).size,2,'one real living room, distinct chair frames')
 const beds=big.fixtures.filter(v=>v.kind==='cot'&&big.zones.find(z=>z.id===v.room)?.kind==='bedroom')
 assert.ok(new Set(beds.map(v=>furnitureLook(big,v).shape)).size>=2,'same residential bedroom purpose, distinct bed frames')
 const appliances=laundry.fixtures.filter(v=>v.kind==='dryer'&&v.room===laundry.zones[0].id)
 assert.equal(new Set(appliances.map(v=>furnitureLook(laundry,v).shape)).size,3,'three actual dryers within the same laundry bank')
 const shelves=shop.fixtures.filter(v=>v.kind==='shelf'&&v.room===shop.zones[0].id)
 assert.equal(new Set(shelves.map(v=>furnitureLook(shop,v).shape)).size,3,'same real retail shelving purpose')
 const packet=decodeTiles(encodeTiles(nextTiles(scene,streamState(),home.zones[0].centre,true)!)),client=receiveTiles(undefined,packet),streamed=floorOf(client,client.plans.get(home.id)!)!
 assert.equal(digest(streamed),digest(home));for(const v of streamed.fixtures)assert.deepEqual(furnitureLook(streamed,v),furnitureLook(home,home.fixtures.find(x=>x.id===v.id)!))
 assert.ok(appearances.size>=24);console.log('Six exact published physical-layout fingerprints; '+appearances.size+' actual shape selections across real rooms; chairs, beds, dryers and shelves differ within their intended use')
})
