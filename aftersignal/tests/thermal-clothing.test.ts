import test from 'node:test'
import assert from 'node:assert/strict'
import {thermalOutfit,thermalColdRate,thermalExposure,thermalItem} from '../survival/thermal.ts'
import {ward,scene} from './ward.ts'
import {grant,refresh,stow,limit} from '../inventory/actors.ts'
import {metabolism} from '../survival/conditions.ts'
import {weatherPositions} from './weather-fixture.ts'
import {restore} from '../persistence.ts'
import {verify} from '../inventory/ledger.ts'

test('Layer warmth, wind and rain protection are independent and bounded; wet fabric loses insulation',()=>{
 const light=thermalOutfit({shirt:'wear_02',pants:'wear_11'}),coat=thermalOutfit({shirt:'wear_02',coat:'wear_08',base:'wear_14',neck:'wear_16'}),rain=thermalOutfit({coat:'wear_06'})
 assert.ok(coat.warmth>light.warmth&&coat.wind>light.wind)
 assert.ok(thermalColdRate(-8,0,false,.8,coat)<thermalColdRate(-8,0,false,.8,light)*.6)
 assert.ok(thermalColdRate(-8,100,false,.8,coat)>thermalColdRate(-8,0,false,.8,coat))
 assert.ok(thermalColdRate(-15,0,false,.8,coat)>thermalColdRate(3,0,false,.8,coat))
 assert.ok(thermalColdRate(-8,0,true,.8,light)<thermalColdRate(-8,0,false,.8,light))
 assert.equal(thermalExposure(1,0),12);assert.ok(Math.abs(thermalExposure(1,rain.rain)-4.2)<1e-8)
 assert.ok(thermalItem('wear_07')!.wind>thermalItem('wear_08')!.wind)
 assert.ok(thermalOutfit({coat:'wear_06',feet:'guard_11'}).rain<=.8)
 for(const a of [-20,0,10,30])for(const w of [0,20,100])assert.ok(Number.isFinite(thermalColdRate(a,w,false,1,coat)))
})
test('Actual ledger clothing layers slow cold on same outdoor tick; removing layer, heating and restart preserve physical state',()=>{
 const {w,s,p,q}=ward(2);w.settlement.day={rain:1,tempC:-8,windX:.8,windY:0};const {open}=weatherPositions(w,scene);Object.assign(p,open);Object.assign(q,open)
 const coat=grant(w,'q','wear_08');grant(w,'q','wear_14');grant(w,'q','wear_16');assert.equal(q.clothing.coat,'wear_08')
 for(let i=1;i<=600;i++){w.t++;metabolism(w,'p',false,false);metabolism(w,'q',false,false)}
 assert.ok(q.vital.cold<p.vital.cold*.7);assert.ok(p.vital.wet>q.vital.wet)
 assert.equal(stow(s,'q',coat,1,limit(q)).code,'');refresh(w,'q');assert.notEqual(q.clothing.coat,'wear_08');assert.ok(verify(s))
 const prior=q.vital.cold;for(let i=1;i<=600;i++){w.t++;metabolism(w,'q',false,false)}assert.ok(q.vital.cold>prior)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(saved.players.q.vital.cold,q.vital.cold);assert.equal(saved.store!.items[coat.id].parent,coat.parent)
 q.heatUntil=w.t+600;for(let i=1;i<=600;i++){w.t++;metabolism(w,'q',false,false)}assert.ok(q.vital.cold<prior)
})
