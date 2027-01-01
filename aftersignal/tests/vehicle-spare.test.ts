import test from 'node:test'
import assert from 'node:assert/strict'
import {roadWheelFixture} from './road-wheel-fixture.ts'
import {vanHeadlightFixture} from './van-headlight-fixture.ts'
import {hardwareView,serviceHardware,hardwareWork,type HardwareMode} from '../inventory/wheel-hardware-service.ts'
import {wheelHardware,hardwareRoot,liftedVehicle,removedWheel,spareDefinition,rimCondition,storedVanSpare} from '../worldgen/wheel-hardware-state.ts'
import {rimPart,hubPart,syncHardware} from '../worldgen/wheel-hardware.ts'
import {roadWheelPart,roadWheelLooks,roadWheelKey,roadWheelDef,syncRoadWheelCondition} from '../worldgen/road-wheels.ts'
import {wheelAt,vanWheelLooks} from '../worldgen/van-wheels.ts'
import {roadWheelReach,roadWheelServiceView,serviceRoadWheel} from '../inventory/road-wheel-service.ts'
import {vanShockPoint,vanShockReach} from '../inventory/shock-service.ts'
import {serviceTyrePressure} from '../inventory/tyre-pressure-service.ts'
import {vanWheelView,wheelService} from '../inventory/van-wheel-service.ts'
import {setTyrePressure,tyrePressure} from '../worldgen/tyre-pressure-state.ts'
import {boardRoad,driveRoad,parkRoad,leaveRoad} from '../worldgen/road-control.ts'
import {boardVan} from '../worldgen/van-control.ts'
import {beginInventory,advanceInventory} from '../inventory/commands.ts'
import {grant,owned,personal,refresh,ground} from '../inventory/actors.ts'
import {issue,verify,rootOf,move,bin,limits} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {retrieveLegacySpare} from '../inventory/legacy-spare.ts'
import {vanLegacySpareOptions} from '../interiors/actions.ts'
import {clear,visible,type World} from '../sim.ts'
import {traversable,type Scene,type Position} from '../worldgen/scene.ts'
import {nearVanRear} from '../worldgen/van-resources.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {view} from '../inventory/access.ts'
import type {Thing} from '../inventory/model.ts'
let seq=0
function gear(w:World,id:string){const s=w.store!,jack=owned(s,id,'garage_01')[0]??grant(w,id,'garage_01'),key=owned(s,id,'tools_04')[0]??grant(w,id,'tools_04');assert.equal(rootOf(s,jack).owner,id);assert.equal(rootOf(s,key).owner,id);return {jack,key}}
function take(w:World,id:string,p:Thing){assert.equal(move(w.store!,p,personal(w.store!,id,'hands')).code,'');refresh(w,id);return p}
function donor(w:World,id:string,def:string,d=100){const p=issue(w.store!,ground(w.store!,w.players[id]),def);p.durability=d;return take(w,id,p)}
function start(w:World,id:string,item:Thing,mode:HardwareMode,original=false){const s=w.store!,a=hardwareView(w,id,original)!;assert.ok(a);assert.equal(beginInventory(w,id,{v:1,type:'UseItem',itemId:item.id,itemRev:item.rev,from:{id:item.parent,rev:bin(s,item.parent)!.rev},option:a.options[mode],commandId:'wheel-stage-'+(++seq),inputSeq:seq}),undefined);const job=w.players[id].packing!;assert.equal(job.until-job.start,hardwareWork[mode].ms/50);return job.until}
function finish(w:World,id:string,until:number){w.t=until;return advanceInventory(w,id,false)!}
function perform(w:World,id:string,item:Thing,mode:HardwareMode,original=false){const r=finish(w,id,start(w,id,item,mode,original));assert.equal(r.code,'OK',r.message);return r}
function assistantPoint(w:World,scene:Scene,id:string,f:ReturnType<typeof roadWheelFixture>['first']){
 const p=w.players[id],v=f.v,c=f.wheel;for(const dx of [-.50,.50,-.35,.35])for(const out of [.26,.1,0]){const yaw=v.yaw,to={...c,x:c.x+dx*Math.cos(yaw)-out*Math.sin(yaw),y:c.y+dx*Math.sin(yaw)+out*Math.cos(yaw)};if(!clear(w,to)||!traversable(scene,w,c,to,'walk'))continue;Object.assign(p,to);if(roadWheelReach(w,id,v)===f.slot)return to}throw Error('Actual two reachable player positions at same wheel')
}
test('exact timed GDD phases, interruption and old stripped save; real second actor supplies one compatible M assembly, refuses absent helper, no duplicate; pressure/patch/flat rim stay separate',()=>{
 const {world:w,scene,first:f,second:g}=roadWheelFixture(['p','q']),s=w.store!,v=f.v,k=f.slot,t=roadWheelPart(s,v,k)!,r=rimPart(s,v.id,k,'M')!,tools=gear(w,'p'),other=structuredClone(s.roadHardware![g.v.id]),jackParent=tools.jack.parent;const qpos=assistantPoint(w,scene,'q',f)
 assert.deepEqual(['prepare','strip','fit','finish','spare-assist'].map(m=>hardwareWork[m as HardwareMode].ms),[3000,4000,6000,2000,4000])
 const prep=perform(w,'p',tools.jack,'prepare');assert.equal(roadWheelPart(s,v,k)!.id,t.id);assert.equal(rimPart(s,v.id,k,'M')!.id,r.id);assert.equal(liftedVehicle(w,v),k);assert.equal(removedWheel(s,v.id),undefined);assert.equal(roadWheelLooks(w,v)![0],5);assert.equal(tools.jack.parent,hardwareRoot(v.id));assert.equal(roadWheelServiceView(w,'p'),undefined)
 const preSave=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(wheelHardware(preSave.store!,v.id)!.removed?.phase,'prepared');assert.ok(verify(preSave.store!))
 const cancel=start(w,'p',tools.key,'strip');w.t+=15;assert.ok(w.t<cancel);assert.equal(advanceInventory(w,'p',true)?.code,'INTERRUPTED');assert.equal(wheelHardware(s,v.id)!.removed?.phase,'prepared');assert.equal(roadWheelPart(s,v,k)!.id,t.id);assert.equal(tools.jack.parent,hardwareRoot(v.id))
 perform(w,'p',tools.key,'strip');assert.equal(roadWheelPart(s,v,k),undefined);assert.equal(roadWheelLooks(w,v)![0],3);assert.equal(rootOf(s,t).kind,'ground');assert.equal(rootOf(s,r).kind,'ground');const legacy=JSON.parse(JSON.stringify(w));delete legacy.store.roadHardware[v.id].removed.operator;const back=restore(legacy,w.region,scene);assert.equal(wheelHardware(back.store!,v.id)!.removed!.jack,tools.jack.id);assert.equal(removedWheel(back.store!,v.id),k);assert.ok(verify(back.store!))
 const spare=donor(w,'q',spareDefinition,78);spare.spareRimCondition=62;setTyrePressure(spare,70);assert.ok(!limits(s,personal(s,'q','hands')));const read=hardwareView(w,'q')!;assert.ok(read.assist);assert.match(quickOptions(w,'q',view(w,'q'),false,{vehicle:v.id,section:'hardware',slot:k}).options.find(o=>o.id==='road-hardware-spare')!.label,/вдвоём/)
 const stale=start(w,'q',spare,'spare-assist');Object.assign(w.players.p,g.wheel);let refused=finish(w,'q',stale);assert.notEqual(refused.code,'OK');assert.match(refused.message,/Напарник/);assert.equal(rootOf(s,spare).owner,'q');assert.equal(removedWheel(s,v.id),k);Object.assign(w.players.p,f.wheel);Object.assign(w.players.q,qpos)
 perform(w,'q',spare,'spare-assist');assert.equal(wheelHardware(s,v.id)!.removed?.phase,'fitted');assert.equal(roadWheelPart(s,v,k)!.id,spare.id);assert.equal(rimPart(s,v.id,k,'M')!.id,spare.id);assert.equal(tyrePressure(spare),70);assert.equal(rimCondition(spare),62);assert.equal(s.roots[roadWheelKey(v.id)].contents.filter(x=>x===spare.id).length,1);assert.ok(!s.roots[hardwareRoot(v.id)].contents.includes(spare.id));assert.equal(roadWheelLooks(w,v)![0],5)
 const fitted=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(wheelHardware(fitted.store!,v.id)!.removed?.phase,'fitted');assert.equal(roadWheelPart(fitted.store!,fitted.roadVehicles!.find(x=>x.id===v.id)!,k)!.id,spare.id);assert.ok(verify(fitted.store!))
 Object.assign(w.players.p,f.door);assert.equal(boardRoad(w,'p',v,0,v.revision),false);Object.assign(w.players.p,f.wheel);perform(w,'p',tools.key,'finish');assert.equal(liftedVehicle(w,v),undefined);assert.equal(rootOf(s,tools.jack).kind,'ground');assert.equal(roadWheelLooks(w,v),undefined);assert.equal(roadWheelServiceView(w,'p')!.assembly,true)
 // Repair/pump on actual complete assembly changes only the tyre.
 assert.equal(move(s,tools.jack,bin(s,jackParent)!).code,'');refresh(w,'p');const patch=grant(w,'p','garage_06'),pump=grant(w,'p','garage_03');spare.tyrePunctured=true;setTyrePressure(spare,40);syncRoadWheelCondition(s,v);let rep=roadWheelServiceView(w,'p')!;assert.equal(serviceRoadWheel(w,'p',patch,rep.option),'');assert.equal(rimCondition(spare),62);assert.equal(tyrePressure(spare),40);rep=roadWheelServiceView(w,'p')!;assert.equal(serviceTyrePressure(w,'p',pump,rep.pressure.pump).code,'');assert.equal(tyrePressure(spare),70);assert.equal(rimCondition(spare),62)
 perform(w,'p',tools.jack,'prepare');perform(w,'p',tools.key,'strip');assert.equal(rootOf(s,spare).kind,'ground');assert.equal(s.roots[spare.parent].contents.filter(id=>id===spare.id).length,1);assert.equal(roadWheelPart(s,v,k),undefined);assert.equal(rimPart(s,v.id,k,'M'),undefined);assert.ok(verify(s));take(w,'p',spare);perform(w,'p',spare,'spare');perform(w,'p',tools.key,'finish');assert.equal(roadWheelPart(s,v,k)!.id,spare.id);assert.equal(rimPart(s,v.id,k,'M')!.id,spare.id);assert.equal(rimCondition(spare),62);assert.deepEqual(s.roadHardware![g.v.id],other);assert.ok(verify(s))
 console.log('ROTLINE_SPARE_PHASES '+JSON.stringify({exactMs:[3000,4000,6000,2000],assistedMs:4000,realPartner:true,interruptionKeepsSupport:true,absentPartnerDenied:true,oldStrippedCompat:true,physicalJointId:spare.id,tyrePressure:[40,70],rimCondition:62,onePhysicalDrop:true,realPreparedAndFittedSave:true}))
})
test('actual incompatible L corner refuses M spare without consumption; original old spare identity restored then physically retrieved at rear and installed as one M object',()=>{
 const {world:w,second:g}=roadWheelFixture(['p','q']),s=w.store!,v=g.v,tools=gear(w,'q'),k=g.slot;perform(w,'q',tools.jack,'prepare');perform(w,'q',tools.key,'strip');const bad=donor(w,'q',spareDefinition,93);const report=hardwareView(w,'q')!;assert.equal(report.size,'L');assert.match(serviceHardware(w,'q',bad,report.options.spare).code,/несовместимы/);assert.equal(rootOf(s,bad).owner,'q');assert.equal(removedWheel(s,v.id),k);assert.ok(verify(s))
 const {world:van,scene}=vanHeadlightFixture(['x','y']),st=van.store!,old=issue(st,st.roots['van/installed'],spareDefinition);old.durability=77;st.equipment.auto_18=old.id;setTyrePressure(old,64);const saved=restore(JSON.parse(JSON.stringify(van)),van.region,scene),r=saved.store!,part=r.items[old.id],hero=saved.players.x;hero.online=true;saved.players.y.online=true;assert.equal(storedVanSpare(r)!.id,old.id);assert.equal(part.durability,77);assert.equal(tyrePressure(part),64)
 const car=saved.sites[1];const rear=Array.from({length:5},(_,i)=>({x:car.x-2.85,y:car.y+(i-2)*.3,level:0})).find(p=>clear(saved,p)&&nearVanRear(saved,p)&&visible(saved,p,car,false));assert.ok(rear);Object.assign(hero,rear);assert.ok(vanLegacySpareOptions(saved,'x').some(a=>a.op==='van-spare-retrieve'&&!a.reason));assert.equal(retrieveLegacySpare(saved,'x'),'');assert.equal(rootOf(r,part).kind,'ground');assert.equal(storedVanSpare(r),undefined);assert.notEqual(retrieveLegacySpare(saved,'x'),'')
 const toolsV=gear(saved,'x'),corner=vanShockPoint(saved,'fl');Object.assign(hero,corner);assert.equal(vanShockReach(saved,'x'),'fl');assert.equal(r.van.tyre,'M');perform(saved,'x',toolsV.jack,'prepare',true);perform(saved,'x',toolsV.key,'strip',true);take(saved,'x',part);perform(saved,'x',part,'spare',true);assert.equal(wheelAt(r,'fl')!.id,part.id);assert.equal(rimPart(r,'van','fl','M')!.id,part.id);assert.equal(rimCondition(part),77);assert.equal(tyrePressure(part),64);assert.ok(liftedVehicle(saved));assert.equal(boardVan(saved,'x'),false);perform(saved,'x',toolsV.key,'finish',true);assert.equal(vanWheelView(saved,'x')!.assembly,true);assert.equal(r.roots['van/installed'].contents.filter(id=>id===part.id).length,1);assert.ok(verify(r))
 const exact=restore(JSON.parse(JSON.stringify(saved)),saved.region,scene);assert.equal(wheelAt(exact.store!,'fl')!.id,old.id);assert.equal(rimPart(exact.store!,'van','fl','M')!.id,old.id);assert.equal(rimCondition(exact.store!.items[old.id]),77);assert.equal(storedVanSpare(exact.store!),undefined);assert.ok(verify(exact.store!))
 console.log('ROTLINE_SPARE_ORIGINAL '+JSON.stringify({incompatible:'L denied',actualOldId:old.id,tyre:77,rim:77,pressure:64,onePhysicalId:true,realRearRetrieval:true,restart:true}))
})
