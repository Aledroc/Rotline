import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {grant,personal} from '../inventory/actors.ts'
import {rootOf,move,pour,fluid,touch,verify} from '../inventory/ledger.ts'
import {collectRain,deployRain,catchVolume} from '../inventory/rain-collector.ts'
import {nourishment} from '../inventory/care.ts'
import {restore} from '../persistence.ts'

test('Real bucket collects game-time rain only outdoors, batches existing ledger changes, keeps exact liquid through restart and pickup',()=>{
 const scene=buildScene('training'),w=district('training',scene);w.mobs=[];const id='p',p=w.players[id]=spawnHero(w,'mechanic',0)
 const s=initialize(w,'rain-collector-test'),bucket=grant(w,id,'camp_07'),filter=grant(w,id,'camp_08'),bottle=grant(w,id,'drink_01');delete bottle.fluid;touch(s,bottle)
 w.settlement.day={tempC:20,rain:1};Object.assign(p,{x:894,y:918.5,level:0});assert.match(deployRain(w,id,bucket),/снаружи/);assert.equal(rootOf(s,bucket).owner,id)
 Object.assign(p,{x:900,y:908,level:0});assert.equal(deployRain(w,id,bucket),'');const root=rootOf(s,bucket),uid=bucket.id;assert.equal(root.kind,'ground');assert.ok(root.rain)
 const baseRev=s.rev;for(let n=20;n<300;n+=20){w.t=n;collectRain(w,root)}assert.equal(s.rev,baseRev);assert.equal(bucket.fluid,undefined)
 w.t=300;collectRain(w,root);assert.equal(bucket.fluid!.ml,38);assert.equal(bucket.fluid!.quality,45);assert.ok(s.rev>baseRev);const rev=s.rev;collectRain(w,root);assert.equal(s.rev,rev)
 assert.ok(Math.abs(catchVolume(3000,1)-384)<1e-9)
 w.settlement.day={tempC:20,rain:0};w.t=600;collectRain(w,root);assert.equal(bucket.fluid!.ml,38)
 w.settlement.day={tempC:-5,rain:1};w.t=900;collectRain(w,root);assert.equal(bucket.fluid!.ml,38)
 w.settlement.day={tempC:20,rain:1};w.t=1000;collectRain(w,root,true);assert.equal(bucket.fluid!.ml,51);assert.equal(pour(s,bucket,bottle,20),'');assert.equal(bucket.fluid!.ml,31);assert.equal(bottle.fluid!.quality,45);assert.equal(nourishment(w,id,filter,bottle),'');assert.equal(bottle.fluid!.quality,100)
 const restored=restore(structuredClone(w),'training',scene),rv=restored.store!.items[uid];assert.equal(rv.fluid!.ml,31);assert.equal(rootOf(restored.store!,rv).rain?.sampled,1000);assert.ok(verify(restored.store!))
 bucket.fluid=fluid('drink_01',9980);w.t=1300;collectRain(w,root);assert.equal(bucket.fluid!.ml,10000);assert.ok(bucket.fluid!.quality<100&&bucket.fluid!.quality>99)
 const fuel=grant(w,id,'camp_07');fuel.fluid=fluid('garage_09',1000);assert.equal(pour(s,fuel,bucket,1),'INCOMPATIBLE')
 assert.equal(move(s,bucket,personal(s,id,'overflow')).code,'');assert.equal(bucket.id,uid);assert.equal(root.rain,undefined);w.t=1600;collectRain(w,root);assert.equal(bucket.fluid!.ml,10000);assert.ok(verify(s))
})
