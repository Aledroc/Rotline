import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene,buildLiveScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {planAt,waterAt} from '../worldgen/scene.ts'
import {weatherAt} from '../survival/weather.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'
// Real pinned OSM geometry only. Provider explicitly disabled, including
// the bundled Krasnodar; no online forecast and no synthetic OSM substitute.
process.env.ROTLINE_OSM_ENDPOINT='off'
const scenes=[await Promise.resolve(buildScene('osm-47.141,9.521~map')),await buildLiveScene('osm-45.04,38.98~map',true)],times=[481500,1557000]
const actual=[]
const sky=(w,t=w.t)=>weatherAt(t,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart)
function outdoor(scene,w){const base=w.sites[0].outside;for(const r of [2,3,4,5,6,8])for(let n=0;n<16;n++){const q={x:base.x+Math.cos(n*Math.PI/8)*r,y:base.y+Math.sin(n*Math.PI/8)*r,level:0};if(clear(w,q)&&!planAt(scene,q)&&!waterAt(scene,q))return q}assert.fail('native real outdoor position')}
function indoor(scene,w){const base=w.sites[0],home=scene.plans.get(base.plan);assert.ok(home);for(const r of [0,.5,1,1.5,2,2.5,3,4])for(let n=0;n<16;n++){const q={x:base.x+Math.cos(n*Math.PI/8)*r,y:base.y+Math.sin(n*Math.PI/8)*r,level:0};if(clear(w,q)&&planAt(scene,q)?.id===home.id)return q}assert.fail('native real shelter position')}
function actor(w,i,q,wet=0){const id=randomUUID(),p=w.players[id]=spawnHero(w,'mechanic',i);Object.assign(p,q);p.vital.wet=wet;readyActor(w,id);assert.ok(clear(w,p));return id}
const textFor=s=>(s.precip<.045?'Воздух':s.snow?'Снег':s.precip>.67?'Ливень':'Дождь')+' · '+(s.tempC>=0?'+':'')+Math.round(s.tempC)+' °C'
async function verifyHUD(v,expected){const s=sky(v.world);assert.equal(s.snow,expected);assert.ok(s.precip>.67);await v.page.locator('#task').filter({hasText:textFor(s)}).waitFor();return {text:textFor(s),...s}}
for(const [i,scene] of scenes.entries()){
 const h=scene.map.header;assert.equal(h.kind,'osm');assert.equal(h.mode,'map');assert.ok(!h.testFixture);let spot,roof,summer,summerWet
 for(const [j,start] of [172,355].entries()){
  const w=district(h.id,scene);assert.deepEqual(w.geo.climateProfile,{version:1,latitude:h.lat,terrain:h.terrain});assert.equal(w.geo.calendarStart,172);w.mobs=[];w.t=times[i];delete w.settlement.day;w.geo.calendarStart=start;spot??=outdoor(scene,w);roof??=indoor(scene,w)
  const aID=actor(w,0,spot),bID=i===0&&j===0?actor(w,1,roof,20):undefined,expected=j===1,front=sky(w);assert.equal(front.snow,expected);assert.ok(front.precip>.67&&front.frontEnd-w.t>2000);if(!j)summer=front;else {assert.equal(front.precip,summer.precip);assert.ok(front.tempC<summer.tempC-16&&front.rain<summer.rain*.55);assert.equal(front.frontStart,summer.frontStart);assert.equal(front.frontEnd,summer.frontEnd)}
  await playtest({world:w,port:5461+i*2+j,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
   const name=i?'krasnodar':'vaduz',season=j?'winter':'summer',a=await open(name+'-'+season,aID);await a.wait((p,v)=>v.geo?.climateProfile?.version===1&&v.geo.climateProfile.latitude===h.lat&&v.geo.calendarStart===start,'actual mapped saved profile');const first=await verifyHUD(a,expected)
   let peer
   if(bID){const b=await open(name+'-sheltered',bID);await b.wait((p,v)=>v.players[aID]?.online&&v.geo.climateProfile.latitude===h.lat,'actual peer shares authoritative saved climate');await a.wait((p,v)=>v.players[bID]?.online,'actual outside and inside');peer=await verifyHUD(b,false);assert.equal(peer.snow,first.snow);assert.equal(peer.precip,first.precip);await b.wait(p=>p.vital.wet<19.97,'real shelter reduces wetness');await b.shot('actual-'+name+'-summer-shelter')}
   await a.page.bringToFront();const initial=a.me.vital.wet;await a.wait(p=>p.vital.wet>initial+.025,'actual weather wets outdoor player',12000);await a.page.waitForTimeout(300);const now=await verifyHUD(a,expected);await a.shot('actual-'+name+'-'+season);const result={region:h.id,latitude:h.lat,terrain:h.terrain,season,actualSky:now,wetBefore:initial,wetAfter:a.me.vital.wet,sourceReal:!h.testFixture};if(peer)result.peer=true
   if(i===0&&j===1){const original=a.me.vital.wet;await a.page.goto('about:blank');await restart();const v=await open(name+'-winter-restored',aID);await v.wait((p,s)=>s.geo.calendarStart===355&&s.geo.climateProfile.latitude===h.lat&&p.vital.wet>=original-.01,'actual saved profile/frost/wetness restart');await verifyHUD(v,true);assert.equal(read().geo.climateProfile.version,1);assert.equal(read().geo.calendarStart,355);await v.shot('actual-'+name+'-winter-restarted');result.restart=true}
   actual.push(result)
  })
 }
}
console.log('ROTLINE_ACTUAL_GEOGRAPHIC_CLIMATE_BROWSER '+JSON.stringify(actual))
