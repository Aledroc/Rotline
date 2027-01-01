import assert from 'node:assert/strict'
import {naturalFleet} from './road-density-fixture.ts'
import {roadCrashFixture} from './road-body-fixture.ts'
import {realWeather} from './vehicle-grip-fixture.ts'
import {spawnHero,interaction,clear,visible} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadElectricalPart,roadStartupReason} from '../worldgen/road-electrical.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {touch,verify} from '../inventory/ledger.ts'
import {ground,rollDrops} from '../inventory/actors.ts'
import {move} from '../inventory/ledger.ts'
import {roadCargoKey} from '../inventory/road-cargo.ts'
import {roadPayload} from '../worldgen/vehicle-suspension.ts'
/** Native seeded sedan and actual facade, exact tested exterior driver and
 * passenger doors. Fixture selects real initial parked poses only. */
export function seatbeltFixture(ids:readonly [string,string]){
 const {world:w,scene}=naturalFleet();w.mobs=[];delete w.settlement.day;w.t=realWeather(w,false)
 for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
 const v=w.roadVehicles!.find(a=>a.kind==='sedan')!,s=w.store!;assert.ok(v);v.condition=100;v.fuelMl=12000;delete v.locked
 for(const name of ['battery','starter','belt','plugs','pump','airFilter'] as const){const p=roadElectricalPart(s,v,name)!;p.durability=100;if(name==='battery')p.charge=80;touch(s,p)}
 const cargo=s.roots[roadCargoKey(v)],floor=ground(s,w.players[ids[0]]);for(const id of cargo.contents.slice())assert.equal(move(s,s.items[id],floor).code,'');rollDrops(w);assert.equal(roadPayload(w,v),0);assert.ok(!roadStartupReason(w,v))
 const route=roadCrashFixture(w,scene,ids[0],v,ids[1]),door=roadDoorPoint(v,0),passenger=roadDoorPoint(v,1);assert.ok([door,passenger].every(p=>clear(w,p)&&visible(w,p,v,false)));assert.ok(interaction(w,ids[0])?.label.startsWith('Сесть за руль'));assert.ok(interaction(w,ids[1])?.label.startsWith('Сесть пассажиром'));assert.ok(verify(s));return {world:w,scene,v,ids,route,door,passenger}
}
