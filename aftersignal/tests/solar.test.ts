import test from 'node:test'
import assert from 'node:assert/strict'
import {calendarAt,scenarioCalendarStart,solarAt,solarSampler,validCalendarStart} from '../worldgen/solar.ts'
import {ambientDarkness} from '../worldgen/daylight.ts'
import {groundSun,shadowOffset} from '../worldgen/shadows.ts'
import {buildScene} from '../worldgen/loader.ts'
import {district} from '../sim.ts'
import {restore} from '../persistence.ts'
import {infectedSightRange} from '../infected/perception.ts'
const ticks=(minutes:number)=>(minutes-1100+1440)%1440*50
const midday=ticks(720)
test('Saved non-leap scenario date, true hemispheres, ordinary dawn/dusk and separate polar day/night',()=>{
 assert.equal(scenarioCalendarStart,172);assert.ok(validCalendarStart(1)&&validCalendarStart(365)&&!validCalendarStart(0)&&!validCalendarStart(366)&&!validCalendarStart(1.5))
 assert.equal(calendarAt(0,172).date,'21.06');assert.equal(calendarAt(16999,172).date,'21.06');assert.equal(calendarAt(17000,172).date,'22.06');assert.equal(calendarAt(17000,365).date,'01.01')
 const summer=solarAt(midday,47.141,171),winter=solarAt(midday,47.141,354),southSummer=solarAt(midday,-47.141,354),southWinter=solarAt(midday,-47.141,171),equator=solarAt(midday,0,171)
 for(const a of [summer,winter,southSummer,southWinter,equator])assert.equal(a.state,'normal')
 assert.equal(summer.date,'21.06');assert.equal(winter.date,'21.12');assert.ok(summer.sunrise!>230&&summer.sunrise!<250&&summer.sunset!>1180&&summer.sunset!<1210);assert.ok(winter.sunrise!>450&&winter.sunrise!<490&&winter.sunset!>950&&winter.sunset!<990)
 assert.ok(summer.sunset!-summer.sunrise!>900);assert.ok(winter.sunset!-winter.sunrise!<540);assert.ok(southSummer.sunset!-southSummer.sunrise!>900&&southWinter.sunset!-southWinter.sunrise!<540);assert.ok(Math.abs((equator.sunset!-equator.sunrise!)-720)<15)
 const north=solarAt(0,78,172),south=solarAt(0,-78,172),northWinter=solarAt(0,78,355),southWinterPolar=solarAt(0,-78,355)
 for(const a of [north,south,northWinter,southWinterPolar]){assert.equal(a.sunrise,undefined);assert.equal(a.sunset,undefined);assert.ok(Number.isFinite(a.altitude)&&Number.isFinite(a.shadowX)&&Number.isFinite(a.shadowY))}
 assert.equal(north.state,'polar-day');assert.equal(north.daylight,true);assert.equal(south.state,'polar-night');assert.equal(south.daylight,false);assert.equal(northWinter.state,'polar-night');assert.equal(southWinterPolar.state,'polar-day');assert.equal(solarAt(0,90,172).state,'polar-day');assert.equal(solarAt(0,-90,172).state,'polar-night')
 const dawn=solarAt(ticks(270),47.141,171),night=solarAt(ticks(60),47.141,171);assert.equal(dawn.daylight,true);assert.equal(night.daylight,false);assert.ok(ambientDarkness(ticks(60),0,night)>.5);assert.ok(ambientDarkness(0,0,north)<.05);assert.ok(ambientDarkness(0,0,south)>.5)
 const morning=solarAt(ticks(480),47.141,171),evening=solarAt(ticks(1020),47.141,171),nCast=groundSun(midday,0,summer),sCast=groundSun(midday,0,southSummer)
 assert.ok(nCast.y>0&&sCast.y<0);assert.ok(groundSun(ticks(480),0,morning).x<0&&groundSun(ticks(1020),0,evening).x>0);assert.equal(groundSun(0,0,south).alpha,0);assert.ok(Math.hypot(nCast.x,nCast.y)<=1.55&&Math.hypot(sCast.x,sCast.y)<=1.55);assert.ok(groundSun(midday,1,summer).alpha<nCast.alpha);assert.ok(shadowOffset(nCast,3).y>0)
 const get=solarSampler(),a=get(0,47.141,172);assert.equal(get(49,47.141,172),a);assert.notEqual(get(50,47.141,172),a);assert.equal(get(49,47.141),undefined);assert.notEqual(get(0,-47.141,172),a)
 console.log('ROTLINE_SOLAR_MODEL '+JSON.stringify({summer:{rise:summer.sunrise,set:summer.sunset,dayLength:summer.sunset!-summer.sunrise!,noonAlt:summer.altitude},winter:{rise:winter.sunrise,set:winter.sunset,dayLength:winter.sunset!-winter.sunrise!,noonAlt:winter.altitude},southSummer:{rise:southSummer.sunrise,set:southSummer.sunset},north: north.state,south:south.state,shadowNorth:nCast,shadowSouth:sCast,dayRollover:calendarAt(17000,172).date}))
})
test('Genuine mapped Vaduz and canonical polar procedural regions use one saved date; exact legacy/training thresholds and persistence',()=>{
 const key='osm-47.141,9.521~map',scene=buildScene(key),w=district(key,scene);assert.equal(scene.map.header.kind,'osm');assert.equal(w.geo!.calendarStart,172);w.t=ticks(270);assert.equal(infectedSightRange(w),24,'physical summer daylight before old fixed06:00')
 const snapshot=JSON.parse(JSON.stringify(w)),r=restore(snapshot,key,scene);assert.equal(r.geo!.calendarStart,172);assert.equal(r.t,w.t);assert.equal(infectedSightRange(r),24)
 const legacy=JSON.parse(JSON.stringify(w));delete legacy.geo.calendarStart;delete legacy.geo.climateProfile;const old=restore(legacy,key,scene);assert.equal(old.geo!.calendarStart,undefined);assert.equal(infectedSightRange(old),8);old.t=ticks(720);assert.equal(infectedSightRange(old),24);old.t=ticks(1200);assert.equal(infectedSightRange(old),8)
 snapshot.geo.calendarStart=0;assert.throws(()=>restore(snapshot,key,scene),/дата игрового календаря/)
 const northScene=buildScene('78,15~polar'),southScene=buildScene('-78,15~polar'),n=district(northScene.map.header.id,northScene),s=district(southScene.map.header.id,southScene);assert.equal(northScene.map.header.kind,'synthetic');assert.equal(southScene.map.header.kind,'synthetic');assert.equal(n.geo!.calendarStart,172);assert.equal(s.geo!.calendarStart,172)
 n.t=ticks(60);s.t=ticks(720);assert.equal(infectedSightRange(n),24,'midnight sun');assert.equal(infectedSightRange(s),8,'polar night at noon');assert.equal(solarAt(n.t,northScene.map.header.lat,n.geo!.calendarStart!).state,'polar-day');assert.equal(solarAt(s.t,southScene.map.header.lat,s.geo!.calendarStart!).state,'polar-night')
 n.geo!.calendarStart=355;s.geo!.calendarStart=355;assert.equal(infectedSightRange(n),8);assert.equal(infectedSightRange(s),24)
 const trainingScene=buildScene('training'),training=district('training',trainingScene);assert.equal(training.geo!.calendarStart,undefined);training.t=ticks(270);assert.equal(infectedSightRange(training),8)
 console.log('ROTLINE_ACTUAL_SOLAR_AUTHORITY '+JSON.stringify({actualMap:scene.map.header.id,latitude:scene.map.header.lat,newSummer0430:infectedSightRange(r),legacy0430:8,northSynthetic:24,southSynthetic:8,polarSeasonReversal:true,oldTraining:true,restart:true}))
})
