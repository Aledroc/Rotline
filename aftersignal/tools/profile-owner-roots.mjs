import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {populate} from '../infected/origin.ts'
import {commonFrame} from '../inventory/public.ts'
const w=district('training',buildScene('training'))
for(let i=0;i<64;i++){
 const id='owner-'+i;w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)
 grant(w,id,'ranged_01');grant(w,id,'ammo_08')
}
for(let i=0;i<600;i++){
 const m={x:930+i%20,y:910+Math.floor(i/20),hp:100,cool:0}
 populate(w,m,'resident');w.mobs.push(m)
}
assert.equal(commonFrame(w),commonFrame(w,false))
let result={old:[],indexed:[]}
for(let round=0;round<6;round++)for(const enabled of round%2?[true,false]:[false,true]){
 for(let warm=0;warm<3;warm++)commonFrame(w,enabled)
 const start=performance.now()
 for(let n=0;n<12;n++)commonFrame(w,enabled)
 result[enabled?'indexed':'old'].push((performance.now()-start)/12)
}
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]
console.log('Rotline owner root read-only projection',JSON.stringify({players:64,rootCount:Object.keys(w.store.roots).length,medianOld:median(result.old),medianIndexed:median(result.indexed)}))
