import assert from 'node:assert/strict'
import {gripFixture,gripGuard} from './vehicle-grip-fixture.ts'
import {roadGroundSurface} from '../worldgen/vehicle-tread-surface.ts'
import {verify} from '../inventory/ledger.ts'
/** Existing explicitly paved native Vaduz 48m route. Move one *existing
 * physical* parked car in the initial isolated save to a verified free
 * position on the real road to provide an actual OBB obstruction; no
 * synthetic geometry, no runtime teleport. */
export function roadMotionFixture(ids:readonly [string,string]){
 const f=gripFixture(ids,false,48),{world,scene,v}=f
 const parked=world.roadVehicles!.find(q=>q!==v&&q.kind==='hatchback')??world.roadVehicles!.find(q=>q!==v)!
 const to={...f.at(18),speed:0,track:undefined}
 const pose={...parked,...to}
 assert.equal(roadGroundSurface(scene,pose),'asphalt')
 // Check actual native hull with the existing object at its candidate point.
 const original={...parked};Object.assign(parked,pose)
 if(!gripGuard(world,scene,parked,parked,parked)){Object.assign(parked,original);assert.fail('actual parked road body has no clear collision-free fixture pose')}
 assert(verify(world.store!))
 return {...f,parked}
}
