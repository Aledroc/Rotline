import {test} from 'node:test'
import assert from 'node:assert/strict'
import {stoveFixture} from './stove-fixture.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {stoveTicks,stoveHeat,stoveDuration} from '../inventory/stove.ts'
import {cookingHeat,nourishment} from '../inventory/care.ts'
import {warmth} from '../survival/conditions.ts'
import {verify,issue} from '../inventory/ledger.ts'
import {ground} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
test('real household stove: one physical fuel lot, shared exact local warmth/cooking, cancellation and restart',()=>{
 const {world:w,scene,floor,stove,owner,partner,board,match,lighter,kettle,vessel,potato}=stoveFixture(['owner','partner']),s=w.store!
 const a=w.players[owner],b=w.players[partner],home={...a},start=(id:string,op='stove-start')=>{
  const o=roomOptions(w,id).find(o=>o.subject===stove.id&&o.op===op)!
  assert.ok(o);assert.equal(o.reason,undefined);assert.ok(useRoom(w,id,exactIntentOf(o)))
 }
 assert.ok(!cookingHeat(w,partner)&&!warmth(w,b));assert.notEqual(nourishment(w,partner,kettle,vessel),'');assert.equal(vessel.fluid?.quality,50)
 start(owner);assert.ok(a.job);workRoom(w,owner,true);assert.equal(a.job,undefined);assert.ok(s.items[board.id]&&s.items[match.id])
 start(owner);start(partner);assert.ok(a.job&&b.job)
 w.t=w.players[owner].job!.until;workRoom(w,owner,false);workRoom(w,partner,false)
 assert.equal(stoveTicks(w,stove.id),stoveDuration);assert.ok(!s.items[board.id]&&!s.items[match.id]);assert.equal(s.items[lighter.id].durability,100)
 assert.ok(cookingHeat(w,owner)&&cookingHeat(w,partner)&&warmth(w,b));assert.ok(!w.power&&!s.spots?.some(q=>q.kind==='fire'))
 assert.equal(nourishment(w,partner,kettle,vessel),'');assert.equal(vessel.fluid?.ml,500);assert.equal(vessel.fluid?.quality,100)
 assert.equal(nourishment(w,partner,potato),'');assert.ok(s.items[potato.id]?.cooked)
 const neighbor=floor.zones.find(z=>z.kind==='living')!.centre
 assert.equal(stoveHeat(w,neighbor),false);assert.equal(stoveHeat(w,{...home,level:1}),false)
 assert.ok(verify(s))
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 assert.equal(stoveTicks(saved,stove.id),stoveDuration)
 assert.ok(!saved.store!.items[board.id]);assert.ok(saved.store!.items[potato.id].cooked)
 w.t+=stoveDuration;assert.equal(stoveTicks(w,stove.id),0);assert.ok(!cookingHeat(w,partner)&&!warmth(w,b))
 // A second finite lot may be used later and voluntarily discarded.
 const fuel=issue(s,ground(s,stove.stand),'build_01',1,w.t)
 start(partner);w.t=b.job!.until;workRoom(w,partner,false)
 assert.ok(!s.items[fuel.id]);assert.equal(s.items[lighter.id].durability,97)
 start(partner,'stove-stop');w.t=b.job!.until;workRoom(w,partner,false)
 assert.equal(stoveTicks(w,stove.id),0);assert.ok(!s.items[fuel.id]&&!warmth(w,b));assert.ok(verify(s))
 console.log('Actual kitchen IDs/geometry unchanged, one fuel/igniter transaction for two jobs, real pre/post cooking, same-room warmth only, exact burn expiry and restored state, no refund.')
})
