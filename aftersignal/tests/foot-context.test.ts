import test from 'node:test'
import assert from 'node:assert/strict'
import {footContextFixture} from './foot-context-fixture.ts'
import {publicFootEligible,localFootKinematics,previewFoot} from '../network/preview-foot.ts'
import {footMotionSpeed} from '../characters/foot-speed.ts'
import {cartSpeedFactor} from '../inventory/cart-service.ts'
import {tick} from '../sim.ts'
import {around,cells,distance} from '../worldgen/spatial.ts'
test('real loaded bleeding wounded foot and aim share exactly the original server speed arithmetic',()=>{
 const {world,scene,fixture,expected}=footContextFixture(['a','b']),p=world.players.a
 assert(publicFootEligible(world,'a'));assert.equal(localFootKinematics(world,'a',{...fixture.direction,run:false,slow:false,quiet:false})!.speed,expected)
 // A direct baseline expression covers legacy cart/drag/generator/hunger and
 // actor public wound/load factors without changing the existing rate.
 const old=(d:{quiet?:boolean,slow:boolean},sprint:boolean,ratio:number,leg:number)=>{
  const speed=(p.vital.drag?.7:d.quiet?.9:d.slow?1.7:p.carry.cart?2.45:sprint?6:p.bag.power_05?2.7:3.6)*(ratio>1?.85:1)*(p.carry.cart?cartSpeedFactor(p.carry.cartCondition):1)
  return speed*(p.body.some(z=>z.loss>=.5)?.75:1)*(leg>=45&&(p.support??0)<=world.t?.65:1)*(p.food<25&&p.bag.power_05?.9:1)
 }
 for(const ratio of [.7,1,1.01,1.6])for(const leg of [0,45,75])for(const sprint of [false,true])for(const quiet of [false,true])for(const slow of [false,true]){
  const d={run:sprint,slow,quiet};assert.equal(footMotionSpeed(p,d,sprint,ratio,leg,world.t),old(d,sprint,ratio,leg))
  p.carry.cart=true;p.carry.cartCondition=42;assert.equal(footMotionSpeed(p,d,sprint,ratio,leg,world.t),old(d,sprint,ratio,leg));delete p.carry.cart;delete p.carry.cartCondition
  p.vital.drag='test';assert.equal(footMotionSpeed(p,d,sprint,ratio,leg,world.t),old(d,sprint,ratio,leg));delete p.vital.drag
 }
 const oldFood=p.food,oldGenerator=p.bag.power_05
 p.food=20;p.bag.power_05=1
 const slowGenerator={run:false,slow:false,quiet:false}
 assert.equal(footMotionSpeed(p,slowGenerator,false,1.1,52,world.t),old(slowGenerator,false,1.1,52))
 p.food=oldFood;if(oldGenerator===undefined)delete p.bag.power_05;else p.bag.power_05=oldGenerator
 const snapshot=JSON.stringify(world),base={x:p.x,y:p.y,level:p.level},warm=new Set(cells(around(base,128))),client={...scene,warm}
 const aimed={...fixture.direction,run:true,slow:false,quiet:false,aiming:true}
 p.aiming=true
 const k=localFootKinematics(world,'a',aimed)!
 assert.equal(k.sprint,false);assert.equal(k.speed,expected)
 const preview=previewFoot(client,world,base,base,aimed,50,k.speed);assert(preview)
 assert(distance(preview,base)>0);assert.equal(k.speed,expected)
 tick(world,new Map([['a',aimed]]))
 assert(distance(p,preview)<1e-8,'same actual authoritative native movement with physical injury and load while aiming')
 p.aiming=false;p.alertness=100
 const normal={...aimed,aiming:false}
 assert.equal(localFootKinematics(world,'a',normal)!.speed,6*.85*.75*.65)
 p.alertness=0;assert.equal(localFootKinematics(world,'a',normal),undefined,'unresolved timed tired sprint not guessed')
 assert.equal(localFootKinematics(world,'a',{...normal,run:false})!.speed,expected)
 p.alertness=100;p.support=world.t+30;assert(!publicFootEligible(world,'a'));assert.equal(localFootKinematics(world,'a',normal),undefined)
 delete p.support
 assert.notEqual(JSON.stringify(world),snapshot,'only actual server tick changed gameplay state')
})
