import assert from 'node:assert/strict'
import test from 'node:test'
import {populate,followStock} from '../infected/origin.ts'
import {adjacent} from '../inventory/access.ts'
import {children,inside,verify} from '../inventory/ledger.ts'
import {beginInventory,byCommand,ref} from '../inventory/commands.ts'
import {owned} from '../inventory/actors.ts'
import {canUnlock} from '../interiors/actions.ts'
import {action,move,tick,type Mob} from '../sim.ts'
import {cellId} from '../worldgen/spatial.ts'
import {restore} from '../persistence.ts'
import {scene,ward} from './ward.ts'

test('AI-03 · служебный ключ перемещается с заражённым и выпадает один раз',()=>{
 const {w,s,inputs}=ward(1)
 let z:Mob|undefined,key:string|undefined
 for(let i=0;i<200;i++){
  s.seed='origin-test-'+i
  const candidate:Mob={x:927,y:910,hp:1,cool:0}
  populate(w,candidate,3)
  const root=s.roots[candidate.lootRoot!]
  const found=inside(s,root).find(v=>v.definitionId==='pocket_03')
  if(found){z=candidate;key=found.id;break}
 }
 assert.ok(z&&key)
 const root=s.roots[z.lootRoot!],owner=s.items[key].keyOwner
 assert.ok(owner?.endsWith('/lock/shift'))
 assert.equal(root.unavailable,true)
 w.mobs=[z]
 const firstCell=cellId(z)
 for(let i=0;i<350&&cellId(z)===firstCell;i++){
  move(w,z,{x:1,y:0},2)
  followStock(w,z)
 }
 assert.notEqual(cellId(z),firstCell)
 assert.equal(root.where?.x,z.x)
 const carriedX=z.x
 const saved=JSON.parse(JSON.stringify(w))
 const next=restore(saved,'training',scene)
 const mob=next.mobs[0],stock=next.store!
 assert.equal(mob.origin,'officer')
 assert.equal(mob.lootRoot,root.id)
 assert.equal(stock.items[key].keyOwner,owner)
 assert.equal(stock.roots[root.id].where?.x,carriedX)
 next.players.p.online=true
 Object.assign(next.players.p,{x:carriedX+.7,y:910,ammo:0,cool:0})
 action(next,'p','hit',{x:-1,y:0})
 assert.equal(next.mobs.length,0)
 assert.equal(stock.roots[root.id].unavailable,false)
 assert.equal(adjacent(next,'p').roots.filter(b=>b.id===root.id).length,1)
 assert.equal(inside(stock,stock.roots[root.id]).filter(v=>v.id===key).length,1)
 action(next,'p','hit',{x:-1,y:0})
 tick(next,inputs)
 assert.equal(inside(stock,stock.roots[root.id]).filter(v=>v.id===key).length,1)
 beginInventory(next,'p',{v:1,type:'Retrieve',commandId:'infected-key',inputSeq:1,from:ref(stock.roots[root.id]),itemId:key})
 for(let i=0;i<100&&!byCommand(stock,'p','infected-key');i++)tick(next,inputs)
 assert.equal(byCommand(stock,'p','infected-key')?.code,'OK')
 assert.equal(owned(stock,'p').filter(v=>v.id===key).length,1)
 assert.ok(canUnlock(next.players.p,owner))
 verify(stock)
})

test('Первоначальные заражённые · реальное снаряжение и закрытый доступ до гибели',()=>{
 const {w}=ward(0)
 // ward clears the active list, but the initial stocks remain owned by this world.
 const roots=Object.values(w.store!.roots).filter(r=>r.id.startsWith('infected/'))
 assert.equal(roots.length,7)
 assert.ok(roots.every(r=>r.unavailable&&children(w.store!,r).some(v=>v.definitionId.startsWith('wear_'))))
})
