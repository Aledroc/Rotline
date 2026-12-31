import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {naturalFleet} from '../tests/road-density-fixture.ts'
import {makeFleetStress} from '../tests/fleet-stress-fixture.ts'
import {commonFrame} from '../inventory/public.ts'
import {interestGroups} from '../network/interest.ts'
// No new server feature: predict the existing conservative AOI geometry on
// the exact actual 12-model representative saved fixture, same radius and
// global-witness identity as the subsequent real-socket A/B. The actual
// runtime hysteresis may still elect global; projection isn't claimed here.
const source=naturalFleet(),results=[]
for(const count of [16,32,64]){
 const ids=Array.from({length:count},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
 const fixture=makeFleetStress(source,ids,true),{world:w,slots}=fixture
 const msg=JSON.parse(commonFrame(w)+'}'),viewers=ids.slice(1).map(id=>({id,x:w.players[id].x,y:w.players[id].y,radius:256}))
 const groups=interestGroups(msg.mobs,viewers),drivers=new Set(slots.filter(v=>v.id).map(v=>v.id)),eligible=new Set(groups.flatMap(g=>g.ids)),eligibleDrivers=[...eligible].filter(id=>drivers.has(id))
 assert.equal(msg.mobs.length,120);assert.equal(slots.length,12);assert.ok(!eligible.has(ids[0]));assert.ok(groups.every(g=>g.mobs.length<=84))
 const row={count,eligibleDrivers:eligibleDrivers.length,eligibleFoot:[...eligible].filter(id=>!drivers.has(id)).length,groups:groups.map(g=>({clients:g.ids.length,mobs:g.mobs.length})),driverLocations:slots.filter(s=>s.id).map(s=>({kind:s.vehicle==='van'?'van':w.roadVehicles.find(v=>v.id===s.vehicle).kind,distanceMetres:Math.round(Math.hypot(s.point.x-fixture.layout.centre.x,s.point.y-fixture.layout.centre.y)),eligible:eligible.has(s.id)})),worthMeasuring:eligibleDrivers.length>=4}
 console.log('ROTLINE_FLEET_AOI_PREFLIGHT '+JSON.stringify(row));results.push(row)
}
if(process.env.ROTLINE_PREFLIGHT_OUT)writeFileSync(process.env.ROTLINE_PREFLIGHT_OUT,JSON.stringify(results))
