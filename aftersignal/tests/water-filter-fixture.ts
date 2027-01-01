import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {ground,personal,refresh,rollDrops,updateCarry} from '../inventory/actors.ts'
import {fluid,issue,touch,verify} from '../inventory/ledger.ts'
/** Real pinned Vaduz open site from the rain screenshots. Test stock is
 * explicitly prepared technical water and a partially used filter, not an
 * invented successful filtration or live rain forecast. */
export function portableFilterWorld(ids:readonly [string,string],remaining=500){
 const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene);w.mobs=[]
 const poses=[{x:1042.1401806440322,y:1003.0584294391936,level:0},{x:1044.088708781456,y:1002.2099013017697,level:0}]
 for(const [i,id] of ids.entries()){const actor=w.players[id]=spawnHero(w,'mechanic',i);actor.bag={};Object.assign(actor,poses[i]);assert.ok(clear(w,actor))}
 const s=initialize(w,'portable-water-filter-fixture'),[a,b]=ids
 const filter=issue(s,personal(s,a,'hands'),'camp_08'),donor=issue(s,personal(s,a,'pocket'),'camp_09')
 filter.filterMl=remaining;touch(s,filter)
 const own=issue(s,personal(s,a,'pocket'),'drink_01');own.fluid=fluid('drink_01',500,45);touch(s,own)
 const empty=issue(s,personal(s,b,'pocket'),'drink_01');delete empty.fluid;touch(s,empty)
 const where={x:(poses[0].x+poses[1].x)/2,y:(poses[0].y+poses[1].y)/2,level:0};assert.ok(clear(w,where)&&visible(w,w.players[a],where,false)&&visible(w,w.players[b],where,false))
 const stock=ground(s,where,'Техническая вода · проверка фильтра'),shared=issue(s,stock,'drink_01');shared.fluid=fluid('drink_01',500,45);touch(s,shared)
 for(const id of ids)refresh(w,id);rollDrops(w);updateCarry(w);assert.ok(verify(s))
 return {w,s,scene,filter,donor,own,shared,empty,stock,at:poses[0],peer:poses[1]}
}
