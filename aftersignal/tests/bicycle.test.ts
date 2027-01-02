import {hullOverlap,roadBounds} from '../worldgen/road-vehicle-state.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {bicycleFixture,bikeSide} from './bicycle-fixture.ts'
import {bicycleCargo,bicycleCapacity,bicyclePhysics,bicycleSpeed,ridingBicycle,bicycleContains,bicycleBlocksHull} from '../worldgen/bicycle-state.ts'
import {bicycleInteraction,bicycleSurface,leaveBicycle} from '../worldgen/bicycle-control.ts'
import {inAnyVehicle,inMobVehicle} from '../worldgen/van-seats.ts'
import {publicFootEligible} from '../network/preview-foot.ts'
import {adjacent,search} from '../inventory/access.ts'
import {ref,beginInventory} from '../inventory/commands.ts'
import {issue,move,verify,mass,used} from '../inventory/ledger.ts'
import {ground,refresh} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import {action,tick,type Input,type World} from '../sim.ts'
import {distance} from '../worldgen/spatial.ts'
import {disconnect} from '../survival/lifecycle.ts'
import {beginGrasp,held} from '../infected/grapple.ts'
const idle:Input={x:0,y:0,run:false,slow:false}
test('Native mapped bicycle uses real independent seat, swept pedal motion, finite basket, actual braking, life/restart and old save',()=>{
 const {w,scene,bike,owner,peer,key,road,item,old}=bicycleFixture(['owner','peer']),p=w.players[owner],q=w.players[peer],s=w.store!,root=s.roots[bicycleCargo],inputs=new Map([[owner,idle],[peer,idle]])
 assert.deepEqual([root.capacityMl,root.maxLoadG,root.lengthMm],[30000,25000,600]);const oldCount=Object.keys(old.store!.items).length,rOld=restore(old,old.region,scene);assert.ok(!rOld.bicycle&&!rOld.store!.roots[bicycleCargo]);assert.equal(Object.keys(rOld.store!.items).length,oldCount)
 assert.ok(adjacent(w,owner).contacts.some(c=>c.id===bicycleCargo&&c.vehicle===true));assert.equal(search(w,owner,{type:'Search',from:ref(root)} as never),'');assert.equal(move(s,item,root).code,'');refresh(w,owner);assert.deepEqual(root.contents,[item.id]);const stock=root.contents.slice(),fuel=s.van.fuel,parkedFuel=w.roadVehicles!.map(v=>v.fuelMl)
 const floor=ground(s,p),tooLong=issue(s,floor,'build_01');assert.notEqual(move(s,tooLong,root).code,'');const heavyA=issue(s,floor,'auto_01'),heavyB=issue(s,floor,'auto_01');assert.equal(move(s,heavyA,root).code,'');assert.equal(move(s,heavyB,root).code,'TOO_HEAVY');assert.equal(move(s,heavyA,floor).code,'');assert.deepEqual(root.contents,stock);const ticket=bicycleInteraction(w,owner)!;assert.ok(ticket&&!ticket.reason);assert.ok(ticket.run());assert.ok(ridingBicycle(w,owner));assert.equal(root.open,false);assert.equal(inAnyVehicle(w,owner),false);assert.equal(inMobVehicle(w,owner),false);assert.equal(publicFootEligible(w,owner,scene),false);assert.ok(!adjacent(w,owner).roots.some(r=>r.id===bicycleCargo));assert.ok(bicycleInteraction(w,peer)?.reason);assert.equal(ticket.run(),false)
 const badCommand=beginInventory(w,owner,{v:1,type:'MoveItem',commandId:'bike-block',inputSeq:1,from:ref(root),itemId:item.id,itemRev:item.rev,to:{id:'p/'+owner+'/hands',rev:s.roots['p/'+owner+'/hands'].rev},count:1});assert.equal(badCommand?.code,'BUSY');assert.equal(s.items[item.id].parent,root.id)
 const start={...bike},energy=p.energy;let travelled=0,peak=0,maxTick=0,phase=p.motion.step;for(let i=0;i<105;i++){const prev={...bike};inputs.set(owner,{...idle,x:key.x,y:key.y,run:true});tick(w,inputs);const d=distance(prev,bike);travelled+=d;maxTick=Math.max(maxTick,d);peak=Math.max(peak,bike.speed);assert.equal(distance(p,bike),0);assert.equal(bike.track,undefined);assert.ok(bicycleSurface(w,scene,bike,bike));assert.ok(d<=bicycleSpeed/20+1e-6)}
 assert.ok(travelled>20&&Math.abs(peak*3.6-24)<1e-8);assert.ok(p.energy<energy-10);assert.notEqual(p.motion.step,phase);assert.equal(s.van.fuel,fuel);assert.deepEqual(w.roadVehicles!.map(v=>v.fuelMl),parkedFuel);assert.equal(leaveBicycle(w,owner),false)
 const brakeStart={...bike};inputs.set(owner,{...idle,resist:true});for(let i=0;i<40&&bike.speed;i++)tick(w,inputs);assert.equal(bike.speed,0);assert.ok(distance(brakeStart,bike)>0&&distance(brakeStart,bike)<5);assert.equal(distance(p,bike),0)
 // The actual bike does not grant enclosed cabin protection. A real nearby
 // living existing normal infected starts the original native grasp.
 const saved=structuredClone(w),m={x:bike.x-Math.sin(bike.yaw)*.78,y:bike.y+Math.cos(bike.yaw)*.78,level:0,hp:100,cool:0,arms:[0,0] as [number,number]};w.mobs.push(m);assert.ok(beginGrasp(w,m,owner));w.mobs=[]
 const raw=structuredClone(saved),restored=restore(raw,w.region,scene);assert.ok(!restored.bicycle!.rider&&!restored.bicycle!.speed);assert.equal(distance(restored.bicycle!,bike),0);assert.deepEqual(restored.store!.roots[bicycleCargo].contents,stock);assert.equal(restored.store!.items[item.id].parent,root.id);assert.ok(!bicycleContains(restored,restored.players[owner],.32));assert.ok(verify(restored.store!))
 for(const change of [(z:World)=>z.bicycle!.x+=.25,(z:World)=>z.bicycle!.rider='unknown',(z:World)=>z.store!.roots[bicycleCargo].maxLoadG=26000,(z:World)=>delete z.bicycle,(z:World)=>z.bicycle!.speed=20]){const bad=structuredClone(saved);change(bad);assert.throws(()=>restore(bad,w.region,scene))}
 assert.ok(leaveBicycle(w,owner));assert.ok(!ridingBicycle(w,owner)&&!bicycleContains(w,p,.32));assert.ok(adjacent(w,owner).contacts.some(c=>c.id===bicycleCargo&&c.vehicle===true));assert.ok(verify(s));const exit={x:p.x,y:p.y};const again=bicycleInteraction(w,owner);assert.ok(again&&!again.reason&&again.run());disconnect(w,owner);assert.equal(bike.rider,'');assert.equal(bike.speed,0);assert.ok(!bicycleContains(w,p,.32));assert.deepEqual(root.contents,stock)
 console.log('ROTLINE_REAL_BICYCLE '+JSON.stringify({road,travelled,maxTick,peakKmh:peak*3.6,energy:[energy,p.energy],brake:distance(brakeStart,bike),exit,stock,oldSave:true,vulnerable:true,actualNoFuel:true,restart:true,disconnect:true}))
})

test('Native legal cycle stops at a real parked hull with no crossing or false coast motion',()=>{
 const {w,scene,bike,owner,peer}=bicycleFixture(['owner','peer']),p=w.players[owner],q=w.players[peer]
 let target:NonNullable<typeof w.roadVehicles>[number]|undefined,selected:typeof bike|undefined,probe:Input|undefined
 outer:for(const car of w.roadVehicles??[])for(const side of [-1,1])for(const offset of [4,4.7,5.4]){
  const yaw=car.yaw+side*Math.PI/2,dx=Math.cos(yaw),dy=Math.sin(yaw),at={...bike,x:car.x+dx*offset,y:car.y+dy*offset,yaw:Math.atan2(-dy,-dx),speed:0},sidePos=bikeSide(w,at)
  if(!bicycleSurface(w,scene,at,at)||!bicycleSurface(w,scene,at,{...at,x:at.x-dx*.5,y:at.y-dy*.5})||!bicycleSurface(w,scene,{...at,...sidePos},at))continue
  let firstBlock=false;for(let m=.1;m<=offset;m+=.10){const next={...at,x:at.x-dx*m,y:at.y-dy*m};if(!bicycleSurface(w,scene,at,next)){firstBlock=hullOverlap(next,bicyclePhysics,car,roadBounds(car));break}}if(!firstBlock)continue
  Object.assign(bike,at);Object.assign(p,sidePos);const a=bicycleInteraction(w,owner);if(!a||a.reason)continue
  target=car;selected=at;probe={...idle,x:-dx,y:-dy};break outer
 }
 assert.ok(target&&selected&&probe,'actual native side near a parked hull');const start={...bike};assert.ok(bicycleInteraction(w,owner)?.run());const inputs=new Map([[owner,probe],[peer,idle]]);for(let i=0;i<100;i++)tick(w,inputs)
 assert.ok(distance(start,bike)>.5);assert.equal(bike.speed,0);assert.ok(bicycleSurface(w,scene,bike,bike));assert.ok(!hullOverlap(bike,bicyclePhysics,target,roadBounds(target)));const blocked={...bike,x:bike.x+probe.x*.23,y:bike.y+probe.y*.23};assert.equal(bicycleSurface(w,scene,bike,blocked),undefined);assert.ok(hullOverlap(blocked,bicyclePhysics,target,roadBounds(target)));const stopped={...bike};for(let i=0;i<10;i++)tick(w,inputs);assert.equal(distance(stopped,bike),0)
 console.log('ROTLINE_REAL_BICYCLE_HULL '+JSON.stringify({target:target.id,metres:distance(start,bike),endGap:distance(target,bike),blocked:true,stableTicks:10}))
})
