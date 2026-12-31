import test from 'node:test'
import assert from 'node:assert/strict'
import {crops,halfDay,makePlot,projectPlot,resetPlot,sowPlot,yieldOf} from '../inventory/garden.ts'

test('Garden clock: real crop identity, exact GDD growth checks, finite yield, skill thresholds',()=>{
 for(const seed of Object.keys(crops) as (keyof typeof crops)[]){
  let p=makePlot({x:1,y:2,level:0},0)
  assert.ok(sowPlot(p,seed,0,0))
  const def=crops[seed]
  for(let n=1;n<=def.days*2;n++){
   // normal care at each half-day check; the elapsed clock remains authoritative
   p.water=65;p.nutrients=70
   const before=JSON.stringify(p)
   const next=projectPlot(p,n*halfDay)
   assert.equal(JSON.stringify(p),before)
   assert.equal(next.water,55);assert.equal(next.nutrients,68)
   assert.deepEqual(next,projectPlot(next,n*halfDay))
   p=next
   if(n<def.days*2)assert.equal(yieldOf(p,7),undefined)
  }
  assert.equal(p.stage,100)
  assert.deepEqual(yieldOf(p,6),{produce:def.produce,count:5})
  assert.deepEqual(yieldOf(p,7),{produce:def.produce,count:5,seed})
  resetPlot(p,p.last);assert.equal(yieldOf(p,7),undefined)
 }
 const seedling=makePlot({x:0,y:0,level:0},0)
 assert.equal(sowPlot(seedling,'farm_12',2,0),false)
 assert.ok(sowPlot(seedling,'farm_12',3,0))
 assert.equal(seedling.seed,'farm_07');assert.equal(seedling.stage,25)
 const s=makePlot({x:0,y:0,level:0},0)
 assert.ok(sowPlot(s,'farm_07',3,0))
 assert.equal(s.stage,0)
})
test('Legacy, stress and huge elapsed time: no fictional harvest, no repeated growth on read',()=>{
 const old={x:1,y:2,level:0,seed:'farm_12',stage:50,water:65,nutrients:50,last:10}
 const upgraded=projectPlot(old,100*halfDay)
 assert.equal(upgraded.stage,50);assert.equal(upgraded.seed,'farm_07');assert.equal(upgraded.last,100*halfDay)
 const raw=makePlot({x:0,y:0,level:0},0);sowPlot(raw,'farm_07',0,0)
 const dry=projectPlot(raw,90_000*halfDay)
 assert.equal(dry.failed,true);assert.equal(dry.adverse,3);assert.equal(dry.last,3*halfDay)
 assert.equal(yieldOf(dry,10),undefined)
 const flooded={...raw,water:100}
 assert.equal(projectPlot(flooded,halfDay).stage,0)
 const harmed={...raw,stage:100,water:50,nutrients:70,adverse:2}
 assert.deepEqual(yieldOf(harmed,7),{produce:'fresh_04',count:4})
})
