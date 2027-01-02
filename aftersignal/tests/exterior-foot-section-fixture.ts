import assert from 'node:assert/strict'
import {district,spawnHero,move,type World} from '../sim.ts'
import {loadScene} from '../worldgen/loader.ts'
import {landingAnchor} from '../worldgen/landing.ts'
import {readyActor} from '../inventory/state.ts'
import {bodyMudFixture} from './body-mud-fixture.ts'
import {actualKeys,distance} from './road-density-fixture.ts'
import {planAt,type Position,type Scene} from '../worldgen/scene.ts'
export const ids=['00000000-0000-4000-8000-000000000841','00000000-0000-4000-8000-000000000842'] as const
export const krasnodar='osm-45.04,38.98~map',landing='osm/relation/13262376@0/0/0'
// Same validated prior saved Vaduz parked vehicles/players as the genuine
// mud scenario; no geometry or physical travel fabricated for the new art.
export function lowSectionWorld(){return bodyMudFixture(ids)}
export async function highSectionWorld(){
 const scene=await loadScene(krasnodar),world=district(krasnodar,scene),anchor=landingAnchor(scene,landing)
 assert(anchor&&scene.map.header.kind==='osm'&&!scene.map.header.testFixture,'actual bundled OSM same earlier native landing')
 world.mobs=[];world.t=18000;delete world.settlement.day
 world.players[ids[0]]=spawnHero(world,'mechanic',0);readyActor(world,ids[0]);Object.assign(world.players[ids[0]],anchor,{track:undefined});assert(!planAt(scene,world.players[ids[0]]))
 return {world,scene,anchor}
}
export function camera(p:Position,k=35,quarter=0){const a=Math.PI*quarter/2,cs=Math.cos(a),sn=Math.sin(a);return (x:number,y:number,h=0)=>[640+k*((cs+sn)*(x-p.x)+(cs-sn)*(y-p.y)),360+k*((cs-sn)*(x-p.x)-(cs+sn)*(y-p.y))/2-h*k]}
export function footRoute(world:World,scene:Scene,id:string){
 const p=world.players[id]
 for(const row of actualKeys){const q:Position={x:p.x,y:p.y,level:0};for(let n=0;n<12;n++)move(world,q,row,1.35);if(distance(p,q)>.55&&!planAt(scene,q)&&!q.track)return row.key}
 throw Error('actual short clear outdoor foot route required')
}
