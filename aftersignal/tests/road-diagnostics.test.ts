import test from 'node:test'
import assert from 'node:assert/strict'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {roadElectricalReach,roadElectricalPoint} from '../inventory/road-electrical-service.ts'
import {roadElectricalPart} from '../worldgen/road-electrical.ts'
import {roadRadiator,roadFan} from '../worldgen/road-cooling.ts'
import {roadOilFilter} from '../worldgen/road-oil.ts'
import {roadDiagnosticGroups,roadDiagnosticInspect,roadDiagnosticMeasure,roadDiagnosticMeter,roadDiagnosticObservation} from '../inventory/road-diagnostics.ts'
import {roadDiagnosticOptions,roomOptions,exactIntentOf,useRoom,workRoom} from '../interiors/actions.ts'
import {grant,refresh,ground} from '../inventory/actors.ts'
import {move,rootOf,touch,verify} from '../inventory/ledger.ts'
import {view} from '../inventory/access.ts'
import {commonFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {clear} from '../sim.ts'
import {roadBounds} from '../worldgen/road-vehicle-state.ts'
function damage(f:ReturnType<typeof roadElectricalFixture>){const s=f.world.store!,a=f.first.v,b=f.second.v;for(const [kind,d] of [['battery',90],['starter',9],['belt',8],['plugs',8],['pump',14],['airFilter',42]] as const){const p=roadElectricalPart(s,a,kind)!;p.durability=d;if(kind==='battery')p.charge=12;touch(s,p)}roadElectricalPart(s,b,'battery')!.charge=67;roadElectricalPart(s,b,'starter')!.durability=37;roadRadiator(s,b)!.durability=23;roadFan(s,b)!.durability=19;s.roadCooling![b.id].coolant=2345;roadOilFilter(s,b)!.durability=17;s.roadOil![b.id].oil=1250;s.roadOil![b.id].engine=53;b.condition=74;return s}
const select=(w:ReturnType<typeof roadElectricalFixture>['world'],id:string,op:string)=>roomOptions(w,id).find(x=>x.op===op)!
function begin(w:ReturnType<typeof roadElectricalFixture>['world'],id:string,op:string,ticks:number){const o=select(w,id,op);assert.ok(o&&!o.reason);assert.ok(useRoom(w,id,exactIntentOf(o)));assert.equal(w.players[id].job?.until!-w.players[id].job?.start!,ticks);return o}
test('real OSM sedan 3s range, 6s exact physical meter and simultaneous multi-cause diagnosis, no charge/part mutation; exact tool identity and private restart',()=>{
 const f=roadElectricalFixture(['p','q']),{world:w,scene,first:{v:a},second:{v:b}}=f,s=damage(f),p=w.players.p,q=w.players.q,charge=roadElectricalPart(s,a,'battery')!.charge,starter=roadElectricalPart(s,a,'starter')!.durability;
 assert.equal(roadDiagnosticOptions(w,'p').length,0);assert.ok(setRoadServicePanel(w,'p',a,a.revision,true));assert.ok(setRoadServicePanel(w,'q',b,b.revision,true))
 assert.ok(select(w,'p',roadDiagnosticMeasure).reason);assert.ok(useRoom(w,'p',exactIntentOf(select(w,'p',roadDiagnosticMeasure))));assert.equal(p.job,undefined);assert.equal(p.notes?.length??0,0)
 const base=begin(w,'p',roadDiagnosticInspect('start'),60);assert.equal(useRoom(w,'q',exactIntentOf(base)),false);w.t+=59;assert.equal(workRoom(w,'p',false),false);assert.equal(p.notes?.length??0,0);w.t++;assert.ok(workRoom(w,'p',false));const rough=roadDiagnosticObservation(p.notes,a,'start')!;assert.match(rough,/критический/);assert.doesNotMatch(rough,/Стартер: ресурс 9%/);assert.doesNotMatch(rough,/Причины:/);assert.equal(roadElectricalPart(s,a,'battery')!.charge,charge)
 const m=grant(w,'p','tools_16'),m2=grant(w,'p','tools_16');refresh(w,'p');const used=roadDiagnosticMeter(w,'p')!,other=used===m?m2:m,oldRoot=s.roots[used.parent]??s.items[used.parent],before=used.durability,otherBefore=other.durability;assert.ok(used===m||used===m2)
 begin(w,'p',roadDiagnosticMeasure,120);w.t+=30;assert.ok(workRoom(w,'p',true));assert.equal(used.durability,before);assert.equal(p.notes!.length,1)
 begin(w,'p',roadDiagnosticMeasure,120);const floor=ground(s,p);assert.equal(move(s,used,floor).code,'');refresh(w,'p');assert.ok(roadDiagnosticMeter(w,'p')===other);w.t+=120;assert.ok(workRoom(w,'p',false));assert.match(p.notice!.text,/Мультиметр/);assert.equal(used.durability,before);assert.equal(other.durability,otherBefore);assert.equal(p.notes!.length,1)
 assert.equal(move(s,used,oldRoot).code,'');refresh(w,'p');assert.equal(roadDiagnosticMeter(w,'p')!.id,used.id)
 begin(w,'p',roadDiagnosticMeasure,120);w.t+=119;assert.equal(workRoom(w,'p',false),false);assert.equal(used.durability,before);assert.equal(p.notes!.length,1);w.t++;assert.ok(workRoom(w,'p',false));const exact=roadDiagnosticObservation(p.notes,a,'start')!;assert.match(exact,/АКБ: заряд 12%/);assert.match(exact,/Стартер: ресурс 9%/);assert.match(exact,/Свечи 8%/);assert.match(exact,/Насос 14%/);assert.match(exact,/Причины:.*АКБ разряжена.*Стартер.*Привод зарядки.*Нет зажигания.*Нет подачи топлива/);assert.equal(used.durability,before-.25);assert.equal(other.durability,otherBefore);assert.equal(roadElectricalPart(s,a,'battery')!.charge,charge);assert.equal(roadElectricalPart(s,a,'starter')!.durability,starter)
 assert.ok(view(w,'p').alerts.includes(exact));assert.ok(!view(w,'q').alerts.includes(exact));assert.ok(!commonFrame(w).includes(exact));assert.equal(q.notes?.length??0,0);assert.ok(verify(s))
 const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert.equal(restored.players.p.notes!.at(-1),exact);assert.equal(restored.store!.items[used.id].durability,before-.25);assert.equal(roadElectricalPart(restored.store!,a,'battery')!.charge,charge);assert.ok(verify(restored.store!))
 console.log('ROTLINE_ROAD_DIAGNOSTIC '+JSON.stringify({vehicle:a.id,baseTicks:60,preciseTicks:120,actualCharge:charge,starter,range:rough,exact,physicalMeter:[before,before-.25],otherMeter:otherBefore,noChargeOrPartsConsumed:true,remoteDenied:true,interruptionAndSubstitutionDenied:true,privateRestart:true}))
})
test('actual cab-side distinct model cooling/oil/body range only, real peer access revision invalidates pending/old ticket, previously installed original untouched',()=>{
 const f=roadElectricalFixture(['p','q']),{world:w,first:{v:a},second:{v:b}}=f,s=damage(f),p=w.players.p,q=w.players.q,original=structuredClone(s.van);assert.ok(setRoadServicePanel(w,'q',b,b.revision,true));assert.ok(setRoadServicePanel(w,'p',a,a.revision,true))
 const reports:string[]=[];for(const g of ['cooling','oil','body'] as const){begin(w,'q',roadDiagnosticInspect(g),60);w.t+=60;assert.ok(workRoom(w,'q',false));reports.push(roadDiagnosticObservation(q.notes,b,g)!)}assert.match(reports[0],/радиатор|Радиатор/);assert.match(reports[0],/Следы течи/);assert.match(reports[1],/Недостаточная смазка/);assert.match(reports[2],/повреждения кузова/);assert.ok(reports.every(n=>!/\b23%\b|\b17%\b|\b74%\b/.test(n)));assert.deepEqual(s.van,original)
 const meter=grant(w,'p','tools_16');refresh(w,'p');const before=meter.durability,old=begin(w,'p',roadDiagnosticMeasure,120);w.t+=15;const nose=roadElectricalPoint(a),side=roadBounds(a).halfWidth*.8;let reached=false
 for(const sign of [-1,1]){Object.assign(q,{...nose,x:nose.x-Math.sin(a.yaw)*side*sign,y:nose.y+Math.cos(a.yaw)*side*sign});if(clear(w,q)&&roadElectricalReach(w,'q',a)){reached=true;break}}assert.ok(reached);assert.ok(setRoadServicePanel(w,'q',a,a.revision,false));w.t+=105;assert.ok(workRoom(w,'p',false));assert.equal(p.job,undefined);assert.equal(meter.durability,before);assert.equal(p.notes?.length??0,0);assert.ok(setRoadServicePanel(w,'q',a,a.revision,true));assert.equal(useRoom(w,'p',exactIntentOf(old)),false);assert.ok(verify(s))
 console.log('ROTLINE_ROAD_DIAG_CAB '+JSON.stringify({vehicle:b.id,reports,peerPanelRevisionInvalidation:true,priorVanExact:true,failedMeterWear:0}))
})
