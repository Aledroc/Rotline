import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,type Mob} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {addRoot,issue} from '../inventory/ledger.ts'
import {populate} from '../infected/origin.ts'
import {commonFrame} from '../inventory/public.ts'

test('Common frame owner roots · exact read-only ordered reserve projection, add and reassign roots',()=>{
 const scene=buildScene('training'),w=district('training',scene)
 for(let i=0;i<16;i++){
  const id='owner-'+i;w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)
  grant(w,id,'ranged_01');grant(w,id,'ammo_08')
 }
 for(let i=0;i<120;i++){
  const m:Mob={x:930+i%10,y:910+Math.floor(i/10),hp:100,cool:0}
  populate(w,m,'resident');w.mobs.push(m)
 }
 const verify=()=>{
  const pre=JSON.stringify(w.store!)
  const old=commonFrame(w,false),fast=commonFrame(w,true)
  assert.equal(fast,old)
  assert.equal(JSON.stringify(w.store!),pre,'projection must remain read-only')
  assert.ok(Object.values(JSON.parse(fast+'}').players).filter((p:any)=>typeof p.weaponReserve==='number').length>=8,'fixture must exercise owner index')
 }
 verify()
 const extra=addRoot(w.store!,'extra-owner-test','pocket','Extra',{owner:'owner-0'})
 issue(w.store!,extra,'ammo_08',1,w.t)
 verify()
 extra.owner='owner-1';verify()
 delete extra.owner;verify()
})
