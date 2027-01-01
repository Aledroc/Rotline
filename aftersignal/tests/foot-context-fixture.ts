import assert from 'node:assert/strict'
import {continuousMotionFixture} from './continuous-motion-fixture.ts'
import {grant,owned,personal,refresh} from '../inventory/actors.ts'
import {issue,verify,rootOf} from '../inventory/ledger.ts'
import {wound} from '../survival/trauma.ts'
/** A true existing OSM room and prior save with a physical heavy part in
 * the player's actual storage and a real leg wound. No injected speed. */
export function footContextFixture(ids:[string,string]){
 const result=continuousMotionFixture(ids),w=result.world,id=ids[0],p=w.players[id],s=w.store!
 const load=grant(w,id,'build_12',3)
 assert.equal(rootOf(s,load).owner,id,'three physical cement sacks were actually carried')
 assert.equal(p.bag.build_12,3)
 assert.equal(p.carry.hands,0,'heavy part is stored, not consuming weapon hands')
 const gun=issue(s,personal(s,id,'hands'),'ranged_01',1,w.t);refresh(w,id)
 assert(owned(s,id,'ranged_01').some(v=>v.id===gun.id))
 assert(p.carry.massG>p.carry.comfortG&&p.carry.massG<=p.carry.comfortG*1.3,'actual overweight but still sprint-eligible payload')
 assert(wound(w,id,6,52,'deep',1)>0)
 assert(p.body[6].trauma>=45&&p.body[6].trauma<70&&p.body[6].loss===.5&&p.hp>1)
 verify(s)
 return {...result,expected:3.6*.85*.75*.65,load:load.id,gun:gun.id}
}
