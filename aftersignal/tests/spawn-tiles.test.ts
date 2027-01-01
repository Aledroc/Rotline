import test from 'node:test'
import assert from 'node:assert/strict'
import {OSM} from '../worldgen/catalog.ts'
import {buildScene} from '../worldgen/loader.ts'
import {landingPreview} from '../worldgen/landing.ts'
import {distance,interest} from '../worldgen/spatial.ts'
import {attachView,canAdvance,confirmTiles,decodeTiles,encodeTiles,firstView,nextTiles,receiveTiles,streamState,tilesMessage} from '../worldgen/sync.ts'

test('off-centre arrival delivers the active house first and refills after acknowledgement',()=>{
 const scene=buildScene(OSM[0].map.id),spawn=scene.map.spawn[0]
 const saved=firstView(scene)
 attachView(scene,saved)
 assert.equal(tilesMessage(scene,streamState(),spawn),saved.payload)
 const {near,id}=landingPreview(scene).landings.find(v=>distance(v.near,spawn)>500)!
 const full=nextTiles(scene,streamState(),near,true)!
 const baseline=JSON.stringify({tiles:encodeTiles(full)})
 const state=streamState(),message=tilesMessage(scene,state,near)!
 assert.ok(Buffer.byteLength(message)<Buffer.byteLength(baseline))
 const first=decodeTiles(JSON.parse(message).tiles)
 assert.deepEqual(new Set(first.warm),interest([near],scene.map.header.bounds).active)
 const client=receiveTiles(undefined,first)
 assert.ok(client.plans.has(id))
 assert.equal(canAdvance(state,near,.4),false)
 assert.equal(confirmTiles(state,0),false)
 assert.equal(tilesMessage(scene,state,near),undefined)
 assert.ok(confirmTiles(state,1))
 assert.ok(canAdvance(state,near,.4))
 const extra=decodeTiles(JSON.parse(tilesMessage(scene,state,near)!).tiles)
 assert.equal(extra.header,undefined)
 const complete=receiveTiles(client,extra)
 const reference=receiveTiles(undefined,decodeTiles(JSON.parse(baseline).tiles))
 assert.deepEqual(complete.map,reference.map)
 assert.ok(confirmTiles(state,2))
 assert.equal(tilesMessage(scene,state,near),undefined)
 console.log('Vaduz first packet bytes',Buffer.byteLength(baseline),'→',Buffer.byteLength(message))
})
