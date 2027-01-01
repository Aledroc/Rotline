import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {conditions,metabolism,sheltered} from '../survival/conditions.ts'
import {weatherAt,exposureRate} from '../survival/weather.ts'
import {stormTick,weatherPositions} from './weather-fixture.ts'
import {carrying,grant} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'

test('Actual district: same saved front for every player, partial intensity changes body and clothes; real roof dries; restart exact',()=>{
 const {w,s,p,q,r}=ward(3)
 w.t=stormTick(w)
 const {open,under}=weatherPositions(w,scene)
 Object.assign(p,open);Object.assign(q,under);Object.assign(r,open)
 grant(w,'r','wear_06')
 assert.equal(r.clothing.coat,'wear_06')
 assert.equal(sheltered(w,p),false);assert.equal(sheltered(w,q),true)
 q.vital.wet=20
 const first=conditions(w)
 assert.equal(first,conditions(w))
 assert.deepEqual(first,weatherAt(w.t,w.region,w.geo!.seed,w.geo!.climateProfile,w.geo!.calendarStart))
 let normal=0,coat=0
 for(let j=1;j<=600;j++){
  w.t++
  if(w.t%20===0){
   const f=weatherAt(w.t,w.region,w.geo!.seed,w.geo!.climateProfile,w.geo!.calendarStart)
   normal+=exposureRate(f.rain,false)*20/3000
   coat+=exposureRate(f.rain,true)*20/3000
  }
  for(const id of ['p','q','r'])metabolism(w,id,false,false)
 }
 assert.ok(Math.abs(p.vital.wet-normal)<1e-8)
 assert.ok(Math.abs(r.vital.wet-coat)<1e-8)
 assert.ok(p.vital.wet>r.vital.wet&&r.vital.wet>0&&q.vital.wet<20)
 assert.ok(carrying(s,'p','wear_02').wet>0)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene)
 assert.deepEqual(conditions(saved),conditions(w))
 assert.equal(saved.players.p.vital.wet,p.vital.wet)
 assert.equal(saved.players.q.vital.wet,q.vital.wet)
})
