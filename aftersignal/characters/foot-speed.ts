import type {World} from '../sim.ts'
import {cartSpeedFactor} from '../inventory/cart-service.ts'
import {ordinaryWalk,runningSpeed,slowWalk,quietWalk} from '../worldgen/locomotion.ts'
type Actor=World['players'][string]
type Control={run:boolean,slow:boolean,quiet?:boolean}
/** Existing server speed decisions isolated as pure functions. The caller
 * still owns action state, timed sprint permission and physical movement. */
export function footSprintGate(p:Actor,d:Control,ratio:number,leg:number,aiming:boolean){
 return !aiming&&!p.vital.drag&&!p.vital.crateGrip&&p.vital.pressure===undefined&&!p.push&&!p.swing&&!d.quiet&&ratio<=1.3&&!p.carry.cart&&leg<70&&d.run&&!d.slow&&!p.winded
}
export function footMotionSpeed(p:Actor,d:Control,sprint:boolean,ratio:number,leg:number,t:number,walk=ordinaryWalk,run=runningSpeed){
 const speed=(p.vital.crateGrip?.9:p.vital.drag?.7:d.quiet?quietWalk:d.slow?slowWalk:p.carry.cart?2.45:sprint?run:p.bag.power_05?2.7:walk)*(ratio>1?.85:1)*(p.carry.cart?cartSpeedFactor(p.carry.cartCondition):1)
 const injured=p.body.some(z=>z.loss>=.5)
 return speed*(injured?.75:1)*(leg>=45&&(p.support??0)<=t?.65:1)*(p.food<25&&p.bag.power_05?.9:1)
}
