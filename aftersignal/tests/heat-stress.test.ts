import {test} from 'node:test'
import assert from 'node:assert/strict'
import {heatStressRate,heatWaterFactor,heatRecoveryFactor,thermalOutfit} from '../survival/thermal.ts'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero} from '../sim.ts'
import {metabolism} from '../survival/conditions.ts'
import {restore} from '../persistence.ts'
import {activeMoodles} from '../hud/moodles.ts'
test('Hot-world pressure is gradual, heavier clothes/activity and real weather change it; heat persists and recovers',()=>{
 const light=thermalOutfit({torso:'wear_01'}),heavy=thermalOutfit({torso:'wear_08',legs:'wear_04',outer:'wear_09'})
 assert.ok(heatStressRate(34,false,0,0,heavy,true,true,false)>heatStressRate(34,false,0,0,light,false,false,false))
 assert.ok(heatStressRate(34,true,1,0,light,false,false,false)<heatStressRate(34,false,0,0,light,false,false,false))
 assert.ok(heatStressRate(19,false,0,0,heavy,false,false,false)<0)
 assert.ok(heatWaterFactor(80)>1&&heatRecoveryFactor(80)<1)
 const scene=buildScene('training'),w=district('training',scene),p=w.players.me=spawnHero(w,'mechanic');w.mobs=[]
 Object.assign(p,{x:900,y:908,water:100,energy:50});w.settlement.day={rain:0,tempC:37,windX:0,windY:0};p.vital.heat=50
 w.t=20;metabolism(w,'me',true,true);assert.ok(p.vital.heat>50);assert.ok(p.water<100)
 assert.ok(activeMoodles(p).some(m=>m.key==='hot'))
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(saved.players.me.vital.heat,p.vital.heat)
 w.settlement.day={rain:0,tempC:19};const prior=p.vital.heat;w.t+=20;metabolism(w,'me',false,false);assert.ok(p.vital.heat<prior)
 const old=JSON.parse(JSON.stringify(w));delete old.players.me.vital.heat;assert.equal(restore(old,'training',scene).players.me.vital.heat??0,0)
})
