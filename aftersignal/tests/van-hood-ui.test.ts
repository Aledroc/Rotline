import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {vanFixture} from './van-fixture.ts'
import {nearVanHood} from '../worldgen/van-resources.ts'
import {vehicleWorkshopView,canOpenVanWorkshop} from '../inventory/van-workshop-view.ts'
import {view} from '../inventory/access.ts'
import {interaction,clear,visible} from '../sim.ts'
import {grant} from '../inventory/actors.ts'
import {garage} from '../inventory/service.ts'
import {nearVanHull} from '../worldgen/van-resources.ts'

test('Hood is distinct from a side door and rear for every facing; only actual local state and installed components are exposed',()=>{
 const {w,s,p,q}=ward(2),f=vanFixture(w,scene,'p','q'),van=w.sites[1]
 for(let yaw=0;yaw<6.2;yaw+=Math.PI/4){
  van.yaw=yaw
  for(const [x,y,expected] of [[2.85,0,true],[0,1.52,false],[-2.85,0,false]] as const){
   const position={x:van.x+Math.cos(yaw)*x-Math.sin(yaw)*y,y:van.y+Math.sin(yaw)*x+Math.cos(yaw)*y,level:0}
   assert.equal(nearVanHood(w,position),expected)
  }
 }
 Object.assign(van,f.start,{yaw:0});Object.assign(p,{x:van.x+2.8,y:van.y})
 Object.assign(q,{x:van.x,y:van.y+1.52})
 assert.ok(clear(w,p)&&visible(w,p,van,false));assert.ok(canOpenVanWorkshop(w,'p'));assert.ok(!canOpenVanWorkshop(w,'q'))
 const st=s.items[s.equipment.auto_04];st.durability=9
 const report=vehicleWorkshopView(w,'p')!;assert.equal(report.rows.find(r=>r.key==='auto_04')?.value,9);assert.deepEqual(report.rows.filter(r=>r.kind==='wheel').map(r=>r.value),[100,100,100,100])
 assert.ok(view(w,'p').workshop);assert.ok(!view(w,'q').workshop)
 assert.ok(!view(w,'p').items.some(v=>v.id===st.id),'installed objects cannot be directly transferred')
 assert.match(interaction(w,'p')?.label??'',/капот/);assert.ok(!interaction(w,'q')?.label.includes('капот'))
 const spare=grant(w,'p','auto_04');spare.durability=89
 if(!p.bag.tools_04)grant(w,'p','tools_04')
 assert.equal(garage(w,'p',spare),'');assert.equal(vehicleWorkshopView(w,'p')!.rows.find(r=>r.key==='auto_04')?.value,89)
 w.driver='q';assert.ok(!vehicleWorkshopView(w,'p'))
})
