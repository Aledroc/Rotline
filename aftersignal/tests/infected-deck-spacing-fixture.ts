import assert from 'node:assert/strict'
import {bridgeFixture} from './infected-bridge-fixture.ts'
/** Reuse the exact previously verified c384822 actual connected dry-bank
 * positions and legally emitted bridge.end cue. Do not shift the target:
 * farther along the bank can legitimately select a different bridge. */
export function deckSpacingFixture(ids:readonly string[],count=6){
 const f=bridgeFixture(ids,count),{bridge}=f
 assert.ok(bridge.lane.bridge&&bridge.lane.foot&&!bridge.lane.vehicle&&bridge.lane.width>=1.5,'actual pedestrian bridge supports native soft spacing')
 return {...f,target:bridge.end,positions:ids.map(id=>({x:f.w.players[id].x,y:f.w.players[id].y,level:f.w.players[id].level??0}))}
}
