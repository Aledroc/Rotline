import assert from 'node:assert/strict'
import {naturalFleet} from './road-density-fixture.ts'
import {spawnHero,clear,visible} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {roadDoorCandidates,roadDoorPoint} from '../worldgen/road-control.ts'
import {roadCargoKey,roadCargoPoint,roadCargoRear} from '../inventory/road-cargo.ts'
import {ground,rollDrops,refresh} from '../inventory/actors.ts'
import {issue,verify} from '../inventory/ledger.ts'
import {freeHands} from '../survival/model.ts'
/** Real existing mapped wagon and independent physical ground board.
 * Only isolated starting save is prepared; no runtime boarding/transfers. */
export function wagonFoldFixture(ids:readonly [string,string]){
 const {world:w,scene}=naturalFleet(),s=w.store!,v=w.roadVehicles!.find(a=>a.kind==='wagon')!;w.mobs=[];delete w.settlement.day
 const [a,b]=ids,p=w.players[a]=spawnHero(w,'mechanic',0),q=w.players[b]=spawnHero(w,'medic',1)
 readyActor(w,a);readyActor(w,b);Object.assign(p,roadCargoRear(v));Object.assign(q,roadDoorPoint(v,2))
 assert.ok(clear(w,p)&&clear(w,q)&&visible(w,q,v,false)&&roadCargoPoint(w,a,v)&&roadDoorCandidates(v,q).includes(2));assert.equal(freeHands(p),2)
 const key=roadCargoKey(v),root=s.roots[key],floor=ground(s,p,'Длинная доска · рядом'),board=issue(s,floor,'build_01')
 rollDrops(w);refresh(w,a);refresh(w,b);assert.ok(verify(s))
 return {world:w,scene,v,ids,key,root,floor,board}
}
