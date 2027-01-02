import assert from 'node:assert/strict'
import {continuousMotionFixture} from './continuous-motion-fixture.ts'
import {wound} from '../survival/trauma.ts'
import {legLimpMask} from '../characters/rig.ts'
export const ids=['00000000-0000-4000-8000-000000000875','00000000-0000-4000-8000-000000000876'] as [string,string]
/** Existing genuinely mapped safe corridor, one actual native prior-save
 * fictional bruise just above the mobility threshold. The same hero's
 * actual existing recovery tick crosses the threshold in live play. */
export function humanLimpFixture(){
 const result=continuousMotionFixture(ids),world=result.world,p=world.players[ids[0]]
 const actual=wound(world,ids[0],6,45.12,'bruise',1)
 const z=p.body[6],seconds=Math.ceil((z.trauma-45)/(z.recovery!*20))+1
 assert(actual>45&&z.trauma>45&&z.loss===0&&p.hp>0&&legLimpMask(p.body)===1,'actual prior-save left-leg game injury')
 assert(seconds>=12&&seconds<=65,'actual bounded existing threshold recovery seconds '+seconds)
 return {...result,seconds,trauma:z.trauma,recovery:z.recovery!,initialHp:p.hp}
}
