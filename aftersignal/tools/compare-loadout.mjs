import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {restore} from '../persistence.ts'
import {buildScene} from '../worldgen/loader.ts'
import {view} from '../inventory/access.ts'
import {handover,carrying,limit} from '../inventory/actors.ts'
import {mass,volume,capacity} from '../inventory/ledger.ts'

const path=process.argv[2]
assert.ok(path,'Передайте путь к каталогу aftersignal, выгруженному из 834d88e')
const load=file=>import(pathToFileURL(resolve(path,file)))
const old=await load('sim.ts'),gen=await load('worldgen/loader.ts'),actors=await load('inventory/actors.ts')
const state=await load('inventory/state.ts'),access=await load('inventory/access.ts'),ledger=await load('inventory/ledger.ts')
assert.equal(old.cfg.version,11)
assert.deepEqual(JSON.parse(readFileSync(resolve(path,'inventory/balance.json'))),JSON.parse(readFileSync('inventory/balance.json')))
const key='training',scene=buildScene(key),oldScene=gen.buildScene(key)
function inspect(w,inventory,weight,size,capacityOf,max){
 const s=w.store,p=w.players.a
 const data=inventory(w,'a')
 return {bag:p.bag,carry:p.carry,over:p.carry.massG>p.carry.comfortG,max:max(p),
  roots:data.roots.map(r=>[r.id,r.capacityMl,r.maxLoadG,r.lengthMm,r.contents]),
  items:data.items.map(v=>[v.id,v.parent,v.definitionId,v.count,v.wet,weight(s,v),size(s,v),capacityOf(v)])}
}
const copy=w=>JSON.parse(JSON.stringify(w))
let count=0
for(const food of [24,25,100])for(const extra of [0,1,2])for(const wet of [0,75]){
 const w=old.district(key,oldScene)
 const p=w.players.a=old.spawnHero(w,'medic')
 w.players.b=old.spawnHero(w,'mechanic',1)
 p.food=food
 for(const d of ['power_05','auto_01'].slice(0,extra))p.bag[d]=1
 const s=state.initialize(w,'pilot')
 const pack=actors.carrying(s,'a','carry_01')
 pack.wet=wet
 ledger.issue(s,pack,'paper_06')
 actors.refresh(w,'a')
 const before=inspect(w,access.view,ledger.mass,ledger.volume,ledger.capacity,actors.limit)
 const saved=copy(w),next=restore(saved,key,scene)
 assert.deepEqual(saved,copy(w))
 const check=after=>assert.deepEqual(inspect(after,view,mass,volume,capacity,limit),before)
 check(next);check(restore(copy(next),key,scene))
 assert.equal(actors.handover(w,'a','b','med_01'),true)
 assert.equal(handover(next,'a','b','med_01'),true)
 const again=restore(copy(next),key,scene)
 assert.deepEqual(inspect(again,view,mass,volume,capacity,limit),inspect(w,access.view,ledger.mass,ledger.volume,ledger.capacity,actors.limit))
 assert.equal(carrying(again.store,'b','med_01').id,actors.carrying(s,'b','med_01').id)
 count++
}
console.log('Совместимость v11 •',count,'миров · состав, доступ, объём, масса, пороги, передача и повторный вход')
