import assert from 'node:assert/strict'
import {roadWheelFixture} from './road-wheel-fixture.ts'
import {loadCargo,roughShockRoute} from './vehicle-suspension-fixture.ts'
import {roadPayload,roadShock,shockKey,syncShockMin} from '../worldgen/vehicle-suspension.ts'
import {wheelSlots} from '../worldgen/van-wheels.ts'
import {verify} from '../inventory/ledger.ts'
/** One actual mapped car+legal rough route, same physical saved start for
 * both independent skill test arms. No runtime teleport or skill grant. */
export function drivingSkillFixture(ids:readonly [string,string]){
 const {world,scene,first}=roadWheelFixture(ids),s=world.store!,car=first.v
 world.players[ids[0]].skills.driving.level=6;world.players[ids[0]].skills.driving.xp=0
 world.players[ids[1]].skills.driving.level=7;world.players[ids[1]].skills.driving.xp=0
 const cargo=loadCargo(world,car.id+'/cargo',ids[0]),ratio=roadPayload(world,car)
 assert.ok(ratio>.74&&ratio<=.76);for(const corner of wheelSlots)assert.equal(roadShock(s,car,corner)!.durability,100)
 const route=roughShockRoute(world,scene,ids[0],car)
 assert.ok(verify(s));return {world,scene,car,cargo,ratio,route,driver:ids[0],peer:ids[1]}
}
