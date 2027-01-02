import assert from 'node:assert/strict'
import {gripFixture} from './vehicle-grip-fixture.ts'
import {loadCargo} from './vehicle-suspension-fixture.ts'
import {roadCargoKey,roadCargoPoint,roadCargoRear} from '../inventory/road-cargo.ts'
import {exposedPickupBed} from '../inventory/pickup-weather.ts'
import {roadPrototype} from '../worldgen/road-prototypes.ts'
import {definition} from '../inventory/catalog.ts'
import {ground,grant,refresh,rollDrops} from '../inventory/actors.ts'
import {mass,move,issue,verify,fluid,touch,limits} from '../inventory/ledger.ts'
import {weatherAt} from '../survival/weather.ts'
import {clear,type World} from '../sim.ts'
export function naturalPickupWeather(w:World,wet:boolean,from=20000){
 for(let t=Math.ceil(from/500)*500;t<from+720000;t+=500){
  const minute=(1100+t/50)%1440;if(minute<590||minute>920)continue
  const samples=[0,200,500,900].map(n=>weatherAt(t+n,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart))
  if(samples.every(x=>x.tempC>4&&!x.snow&&(wet?x.rain>=.65:x.rain===0)))return t
 }
 throw Error('No actual appropriate natural Vaduz '+(wet?'rain':'dry')+' front')
}
/** Real pre-start stock and two legal native vehicle contacts on an existing
 * bundled OSM district. Actual simulated weather, transfer and persistence
 * are never edited after the browser is launched. */
export function pickupWeatherFixture(ids:readonly [string,string]){
 const [owner,peer]=ids,f=gripFixture(ids,true,48,'pickup'),{world:w,scene,v}=f,s=w.store!,p=w.players[owner],q=w.players[peer]
 w.t=naturalPickupWeather(w,true);const key=roadCargoKey(v),root=s.roots[key]
 Object.assign(p,roadCargoRear(v));assert.ok(clear(w,p)&&roadCargoPoint(w,owner,v)&&exposedPickupBed(scene,v))
 const closed=w.roadVehicles!.filter(x=>x!==v&&!x.locked&&roadPrototype(x.kind).cargo.bedEnd===undefined).sort((a,b)=>Number(b.kind==='sedan')-Number(a.kind==='sedan')).find(x=>{Object.assign(q,roadCargoRear(x));return clear(w,q)&&!!roadCargoPoint(w,peer,x)})
 assert.ok(closed,'actual parked enclosed native vehicle with legal rear contact')
 const closedRoot=s.roots[roadCargoKey(closed)],floor=ground(s,p),otherFloor=ground(s,q)
 for(const id of closedRoot.contents.slice())assert.equal(move(s,s.items[id],otherFloor).code,'')
 // Initial direct coats, bag exterior and towels legally fit nearly exactly
 // at the actual 620kg cap. Identical garment inside bag is protected.
 const coat=issue(s,floor,'wear_08'),coat2=issue(s,floor,'wear_08'),bag=issue(s,floor,'carry_02'),nested=issue(s,bag,'wear_08'),towel=issue(s,floor,'wash_02'),can=issue(s,floor,'camp_07')
 can.fluid=fluid('drink_01',1500);touch(s,can)
 const samples=[coat,coat2,bag,towel,can],sampleMass=samples.reduce((n,a)=>n+mass(s,a),0)
 const filled=loadCargo(w,key,owner,(root.maxLoadG-sampleMass-1)/root.maxLoadG)
 assert.equal(filled.root,root);for(const a of samples)assert.equal(move(s,a,root).code,'')
 // Same genuine catalogue stock, no bypass of the actual physical limit.
 for(const d of ['salvage_12','salvage_03']){const def=definition(d);let left=Math.floor((root.maxLoadG-mass(s,root))/def.massG);while(left){const n=Math.min(left,def.stack),a=issue(s,floor,d,n);assert.equal(move(s,a,root).code,'');left-=n}}
 assert.ok(root.maxLoadG-mass(s,root)<=1);assert.equal(limits(s,root),'')
 const protectedCoat=issue(s,otherFloor,'wear_08');assert.equal(move(s,protectedCoat,closedRoot).code,'')
 const deposit=grant(w,owner,'salvage_12'),other=issue(s,floor,'camp_07');refresh(w,owner);rollDrops(w)
 assert.ok(verify(s));assert.equal(root.open,false);assert.equal(closedRoot.open,false)
 return {...f,owner,peer,root,key,closed,closedRoot,coat,coat2,bag,nested,towel,can,other,deposit,protectedCoat,dryMass:mass(s,root),originalContents:[...root.contents]}
}
