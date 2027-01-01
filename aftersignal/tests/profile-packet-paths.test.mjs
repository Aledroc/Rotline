import test from 'node:test'
import assert from 'node:assert/strict'
import {packetPaths,category} from '../tools/profile-packet-paths.mjs'
test('actual compact raw attribution partitions exact operation text and recipient suffix without mutation',()=>{
 const ops=[
  {op:'replace',path:'/players/a/motion/distance',value:1.75},
  {op:'replace',path:'/players/a/motion/step',value:.5},
  {op:'replace',path:'/players/b/water',value:98.3142},
  {op:'replace',path:'/players/b/vital/life',value:3},
  {op:'replace',path:'/players/b/body/0/loss',value:.15},
  {op:'replace',path:'/players/a/x',value:34},
  {op:'replace',path:'/mobs/1/x',value:2},
  {op:'add',path:'/mobs/1/strike',value:{start:42}},
  {op:'replace',path:'/roadVehicles/2/yaw',value:.2},
  {op:'replace',path:'/roadVehicles/2/fuelMl',value:12000},
  {op:'replace',path:'/sites/1/x',value:56},
  {op:'replace',path:'/geo/changes/door~1foo/open',value:true}
 ],packet={snapshotV1:1,snapshotTick:43,snapshotBase:42,snapshotPatch:ops,events:[{seq:5,type:'noise'}],inputAck:19,fourthBed:{found:true}}
 const before=JSON.stringify(packet),r=packetPaths(packet)
 assert.equal(r.compact,true);assert.equal(JSON.stringify(packet),before)
 for(const op of ops)assert.deepEqual(r.stats[category(op.path)],{bytes:Buffer.byteLength(JSON.stringify(op)),ops:1})
 assert.equal(Object.values(r.stats).reduce((n,v)=>n+v.ops,0),ops.length)
 assert.equal(r.stats['local.events'].bytes,Buffer.byteLength(JSON.stringify({events:packet.events}))-2)
 assert.equal(r.stats['local.fourthBed'].bytes,Buffer.byteLength(JSON.stringify({fourthBed:packet.fourthBed}))-2)
 assert.ok(!r.stats['common.snapshotTick'])
})
test('keyframe raw attribution counts actual distinct field bytes (not additive compressed sizes)',()=>{
 const packet={snapshotV1:1,snapshotTick:50,t:50,players:{a:{x:1}},mobs:[{uid:'z'}],roadVehicles:[{id:'road/a'}],events:[]}
 const r=packetPaths(packet);assert.equal(r.compact,false);assert.deepEqual(Object.keys(r.stats).sort(),['full.mobs','full.other','full.players','full.roadVehicles','local.events'])
 assert.equal(r.stats['full.players'].bytes,Buffer.byteLength(JSON.stringify({players:packet.players}))-2)
})
