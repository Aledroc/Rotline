import test from 'node:test'
import assert from 'node:assert/strict'
import {generatorEnergy,powerHour,blockWh} from '../inventory/generator-state.ts'

const close=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
test('Game energy: actual load plus bounded charge, exact diesel/resource, one hour',()=>{
 let next={charge:100,fuel:1000,durability:100}
 for(let i=0;i<powerHour;i++)next=generatorEnergy(next.charge,next.fuel,next.durability,72)
 close(next.charge,370);close(next.fuel,1000-(250+350*372/2000));close(next.durability,99.5)
 let full={charge:blockWh,fuel:1000,durability:80}
 for(let i=0;i<powerHour;i++)full=generatorEnergy(full.charge,full.fuel,full.durability,72)
 close(full.charge,600);close(full.fuel,1000-(250+350*72/2000));close(full.durability,79.5)
})
test('Generator exhaustion, idle, output bound and rain wear are finite and deterministic',()=>{
 const empty=generatorEnergy(0,.01,100,72)
 assert.equal(empty.fuel,0);assert.equal(empty.running,false);assert.ok(empty.charge>=0&&empty.charge<.1)
 const worn=generatorEnergy(100,1000,.00001,72)
 assert.equal(worn.durability,0);assert.equal(worn.running,false)
 assert.ok(worn.fuel>999)
 const idle=generatorEnergy(600,1000,100,0)
 close(idle.charge,600);close(idle.fuel,1000-250/powerHour)
 const heavy=generatorEnergy(100,1000,100,2500,1)
 assert.equal(heavy.outputW,2000);assert.ok(heavy.charge<100)
 assert.ok(heavy.durability<generatorEnergy(100,1000,100,2500,0).durability)
 assert.deepEqual(heavy,generatorEnergy(100,1000,100,2500,1))
})
