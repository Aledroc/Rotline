import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {weatherAt,weatherSampler,weatherHour,weatherDay} from '../survival/weather.ts'
import {mappedClimateProfile,geographicClimate,type GeographicClimate} from '../survival/geographic-climate.ts'
import {buildScene,buildLiveScene} from '../worldgen/loader.ts'
import {district} from '../sim.ts'
import {restore} from '../persistence.ts'
import {conditions} from '../survival/conditions.ts'
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
const oldFingerprints='4351763e91df6186544e51250fdd84c4285539073b95bf20fe3fc34593c9449b'
const sampleAt=(w:ReturnType<typeof district>,t=w.t)=>weatherAt(t,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart)
function pair(w:ReturnType<typeof district>,t:number){const p=w.geo!.climateProfile!,s=weatherAt(t,w.region,w.geo!.seed,p,172),winter=weatherAt(t,w.region,w.geo!.seed,p,355)
 assert.ok(s.tempC>10&&winter.tempC<-.7&&s.precip>.67&&s.frontEnd-t>2000);assert.equal(s.precip,winter.precip);assert.equal(s.windX,winter.windX);assert.equal(s.windY,winter.windY);assert.equal(s.frontStart,winter.frontStart);assert.equal(s.frontEnd,winter.frontEnd);assert.equal(s.snow,false);assert.equal(winter.snow,true);assert.ok(winter.rain<s.rain*.55);assert.ok(s.tempC-winter.tempC>16)
 return {id:w.region,t,summer:s,winter}
}
test('Mapped-only profile: exact 77 old weather samples, two genuine OSM headers, server sampler, save/restart, seasonal rain/snow',async()=>{
 const samples=['training','osm-47.141,9.521~map','osm-45.04,38.98~map','78,15~polar','-78,15~polar','51.5,-0.13~island','47.14,9.52~forest'].map(region=>[region,[0,20,18000,18020,19500,31000,72000,72020,110500,461000,720000].map(t=>weatherAt(t,region,region==='training'?undefined:'legacy-climate-seed'))]);assert.equal(digest(samples),oldFingerprints)
 const oldEndpoint=process.env.ROTLINE_OSM_ENDPOINT;process.env.ROTLINE_OSM_ENDPOINT='off'
 try{
  const scenes=[buildScene('osm-47.141,9.521~map'),await buildLiveScene('osm-45.04,38.98~map',true)],times=[461000,110500],proof=[]
  for(const [i,scene] of scenes.entries()){
   const h=scene.map.header,w=district(h.id,scene),p=w.geo!.climateProfile!;assert.equal(h.kind,'osm');assert.equal(h.mode,'map');assert.ok(!h.testFixture);assert.deepEqual(p,{version:1,latitude:h.lat,terrain:h.terrain});assert.deepEqual(p,mappedClimateProfile(h));assert.equal(w.geo!.calendarStart,172);assert.ok(!mappedClimateProfile({...h,testFixture:true}));assert.ok(!mappedClimateProfile({...h,mode:'fill'}));w.t=times[i];delete w.settlement.day
   assert.deepEqual(conditions(w),sampleAt(w));assert.equal(conditions(w),conditions(w));const cached=weatherSampler(),first=cached(w.t,w.region,w.geo!.seed,p,172);assert.equal(cached(w.t+1,w.region,w.geo!.seed,{...p},172),first);assert.notEqual(cached(w.t,w.region,w.geo!.seed,{...p},355),first)
   proof.push(pair(w,w.t));const saved=restore(JSON.parse(JSON.stringify(w)),h.id,scene);assert.deepEqual(saved.geo!.climateProfile,p);assert.deepEqual(conditions(saved),conditions(w))
   const old=JSON.parse(JSON.stringify(w));delete old.geo.climateProfile;const legacy=restore(old,h.id,scene);assert.equal(legacy.geo!.climateProfile,undefined);assert.equal(legacy.geo!.calendarStart,172);assert.deepEqual(conditions(legacy),weatherAt(w.t,w.region,w.geo!.seed));assert.notDeepEqual(conditions(legacy),conditions(w))
   const bad=JSON.parse(JSON.stringify(w));bad.geo.climateProfile.latitude+=.01;assert.throws(()=>restore(bad,h.id,scene),/профиль игрового климата/)
   bad.geo.climateProfile.latitude=p.latitude;bad.geo.climateProfile.version=2;assert.throws(()=>restore(bad,h.id,scene),/профиль игрового климата/)
  }
  console.log('ROTLINE_ACTUAL_GEOGRAPHIC_CLIMATE '+JSON.stringify({oldSamples:77,proof}))
 }finally{if(oldEndpoint===undefined)delete process.env.ROTLINE_OSM_ENDPOINT;else process.env.ROTLINE_OSM_ENDPOINT=oldEndpoint}
})
test('Seasonal model exercises explicitly procedural headers only; old procedural saves remain exact and smooth wetting around freezing',()=>{
 const field=[['78,15~polar',78],['-78,15~polar',-78],['0.5,35~forest',.5]] as const,results=[]
 for(const [key,lat] of field){const scene=buildScene(key),w=district(key,scene),h=scene.map.header;assert.equal(h.kind,'synthetic');assert.equal(h.lat,lat);assert.equal(w.geo!.climateProfile,undefined);assert.equal(mappedClimateProfile(h),undefined);assert.deepEqual(conditions(w),weatherAt(w.t,w.region,w.geo!.seed))
  // Model-only sample from actual canonical procedural header, never saved as
  // mapped climate nor represented as real imported geography/weather.
  const p:GeographicClimate={version:1,latitude:h.lat,terrain:h.terrain},summer=geographicClimate(p,172,0),winter=geographicClimate(p,355,0)
  if(lat>=66.5)assert.ok(summer.base>0&&winter.base<-20);else if(lat<=-66.5)assert.ok(summer.base<-20&&winter.base>0);else assert.ok(summer.base>20&&winter.base>20&&Math.abs(summer.base-winter.base)<4)
  const invalid=JSON.parse(JSON.stringify(w));invalid.geo.climateProfile=p;assert.throws(()=>restore(invalid,key,scene),/профиль игрового климата/);results.push({key,latitude:lat,summer,winter,modelOnly:true})
 }
 const training=buildScene('training'),w=district('training',training);assert.equal(w.geo!.climateProfile,undefined);assert.equal(mappedClimateProfile(training.map.header),undefined)
 const key='osm-47.141,9.521~map',seed='osm-47.141,9.521',profile:GeographicClimate={version:1,latitude:47.141,terrain:'city'};let last=weatherAt(461000,key,seed,profile,355),maxTemp=0,maxRain=0,crossed=false
 for(let t=461020;t<480000;t+=20){const n=weatherAt(t,key,seed,profile,355);maxTemp=Math.max(maxTemp,Math.abs(n.tempC-last.tempC));maxRain=Math.max(maxRain,Math.abs(n.rain-last.rain));if(n.snow!==last.snow&&n.precip>.5)crossed=true;last=n}
 assert.ok(maxTemp<.1&&maxRain<.03&&crossed,JSON.stringify({maxTemp,maxRain,crossed}));console.log('ROTLINE_GEOGRAPHIC_PHASE '+JSON.stringify({results,crossed,maxTemp,maxRain}))
})
