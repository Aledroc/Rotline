import assert from 'node:assert/strict'
import {thermocaseFixture} from '../tests/thermocase-fixture.ts'
import {decay,closeCase} from '../inventory/climate.ts'
import {closeCase as oldLatch} from '../inventory/climate-baseline-case.ts'
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,JSON.stringify({a,b}))
function run(latch){
 const {world:w,box,ice,sample}=thermocaseFixture(['a','b'])
 // Actual existing authoritative inventory ordering: decay first, then
 // latch. Same genuine items and ticks; baseline old exact latch only.
 const toggle=()=>{decay(w);assert.equal(latch(w,box),'')}
 toggle();decay(w)
 w.t+=1800;decay(w);toggle()
 const opened=ice.charge,warm=sample.warm,openTick=w.t
 w.t+=3600;decay(w);assert.equal(ice.charge,opened);toggle()
 const resealed=ice.charge,resealTick=w.t
 w.t+=180;decay(w)
 return {opened,resealed,remaining:ice.charge,openTicks:resealTick-openTick,closedTicks:180,warmBefore:warm,warmAfter:sample.warm,born:sample.born}
}
const old=run(oldLatch),next=run(closeCase)
close(old.opened,90);close(next.opened,90);close(old.resealed,90);close(next.resealed,90);close(old.remaining,69);close(next.remaining,89)
close(next.remaining-old.remaining,20)
assert.equal(old.warmAfter,next.warmAfter,'no retroactive new age or warmth')
console.log('ROTLINE_ACTUAL_CASE_RED '+JSON.stringify({old,next,wrongExtraOpenDrain:next.remaining-old.remaining}))
