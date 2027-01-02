import assert from 'node:assert/strict'
import {continuousMotionFixture} from './continuous-motion-fixture.ts'
import {spawnHero} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {expire} from '../survival/lifecycle.ts'
import {verify} from '../inventory/ledger.ts'
import {distance} from '../worldgen/spatial.ts'

/** Actual mapped floor and route, native lifecycle creates a real loaded
 * remains root from a third saved profile. No direct fixture carrier grant. */
export function dragMotionFixture(ids:[string,string,string]){
 const {world,scene,fixture}=continuousMotionFixture([ids[0],ids[1]])
 const dead=world.players[ids[2]]=spawnHero(world,'mechanic',2)
 readyActor(world,ids[2])
 Object.assign(dead,{x:(fixture.start.x+fixture.peer.x)/2,y:(fixture.start.y+fixture.peer.y)/2,level:0})
 expire(world,ids[2]);dead.online=false
 const body=world.dead.find(b=>b.record===dead.vital.deceased)!
 assert(body?.root&&body.record&&!body.down&&!body.converted&&!body.carrier&&distance(body,fixture.start)<1.4,'native deceased body and real reach')
 const root=world.store!.roots[body.root],contents=root.contents.slice()
 assert(contents.length>0&&!root.unavailable&&verify(world.store!))
 assert(!world.players[ids[0]].vital.drag)
 return {world,scene,fixture,body,root,contents}
}
