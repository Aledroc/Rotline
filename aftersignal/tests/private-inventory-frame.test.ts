import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {grant,carrying,refresh} from '../inventory/actors.ts'
import {touch} from '../inventory/ledger.ts'
import {view} from '../inventory/access.ts'
import {privateInventoryFrames,inventoryKeepaliveTicks} from '../network/private-inventory-frame.ts'
import type {InventoryView} from '../inventory/model.ts'
const wire=(view:InventoryView)=>JSON.stringify({inventory:view})
test('Q0.2 exact private inventory: only global rev excluded, complete original bytes and real unrelated ledger mutation',()=>{
 const scene=buildScene('training'),w=district('training',scene),ids=[randomUUID(),randomUUID()]
 w.mobs=[]
 for(const [i,id] of ids.entries())w.players[id]=spawnHero(w,i?'mechanic':'medic',i)
 const s=initialize(w,'private-inventory-exact'),a=ids[0],b=ids[1],memo=privateInventoryFrames()
 const first=view(w,a),keep=wire(first)
 assert.equal(memo.packet(first,100).wire,keep)
 const remote=grant(w,b,'camp_06');refresh(w,b)
 const second=view(w,a)
 assert(second.rev>first.rev)
 assert.deepEqual({...JSON.parse(wire(first)).inventory,rev:second.rev},JSON.parse(wire(second)).inventory,'actual unrelated private grant changes ONLY global rev')
 assert.equal(memo.packet(second,101).wire,undefined)
 assert.equal(memo.packet(second,100+inventoryKeepaliveTicks-1).suppressed,true)
 assert.equal(memo.due(100+inventoryKeepaliveTicks),true)
 assert.equal(memo.packet(second,100+inventoryKeepaliveTicks).wire,wire(second))
 touch(s,remote);assert.equal(memo.packet(view(w,a),121).suppressed,true)
 const own=carrying(s,a,'drink_01')!;touch(s,own)
 const ownChanged=view(w,a)
 assert.equal(memo.packet(ownChanged,122).wire,wire(ownChanged),'real visible item and ancestor revision immediately sent')
 assert.equal(memo.packet(ownChanged,123,true).wire,wire(ownChanged),'forced receipt, refresh')
 memo.clear();assert.equal(memo.packet(ownChanged,124).wire,wire(ownChanged),'new subscription')
 const clone=()=>structuredClone(ownChanged)
 for(const modify of [
  (x:InventoryView)=>{x.roots[0].rev++},
  (x:InventoryView)=>{x.items[0].rev++},
  (x:InventoryView)=>{x.sizes[x.items[0].id].massG++},
  (x:InventoryView)=>{x.money++},
  (x:InventoryView)=>{x.contacts.push({id:'new-real-contact',rev:1,label:'fixture',ms:250})},
  (x:InventoryView)=>{x.pinned.push(x.items[0].id)}
 ]){
  const gate=privateInventoryFrames(),changed=clone();gate.packet(ownChanged,0);modify(changed)
  assert.equal(gate.packet(changed,1).wire,wire(changed))
 }
 assert.equal(wire(first),keep,'never mutate input')
 const ambiguous=clone();Object.assign(ambiguous.sizes,{sample:{other:true,rev:ambiguous.rev,roots:[]}})
 const failOpen=privateInventoryFrames();for(let i=0;i<2;i++)assert.equal(failOpen.packet(ambiguous,i).wire,wire(ambiguous),'nested identical marker is not a top-level guess')
 const tiny=privateInventoryFrames(1);for(let i=0;i<2;i++)assert.equal(tiny.packet(ownChanged,i).wire,wire(ownChanged),'oversize preserves native bytes')
 const reorder=Object.assign({rev:ownChanged.rev},ownChanged)
 assert.equal(failOpen.packet(reorder,2).wire,wire(reorder),'different key order fail-open')
 const escaped=clone();escaped.alerts.push('literal ,"rev":'+escaped.rev+',"roots":')
 const gate=privateInventoryFrames();assert.equal(gate.packet(escaped,0).wire,wire(escaped));assert(gate.packet(escaped,1).suppressed)
 console.log('ROTLINE_PRIVATE_EXACT '+JSON.stringify({initialBytes:Buffer.byteLength(keep),unrelatedRevisions:[first.rev,second.rev],ownRevision:ownChanged.rev,keepaliveTicks:inventoryKeepaliveTicks,exact:true}))
})
