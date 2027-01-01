import {roadRearGlassSlots} from '../worldgen/road-rear-glass.ts'
import {roadWindowSlots} from '../worldgen/road-windows.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {roadElectricalFixture} from './road-electrical-fixture.ts'
import {roadElectricalServiceView} from '../inventory/road-electrical-service.ts'
import {roadWorkshopRows} from '../hud/road-workshop.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {roadWheelPart,syncRoadWheelCondition} from '../worldgen/road-wheels.ts'
import {roadBrakePart} from '../worldgen/road-brakes.ts'
import {roadOilFilter} from '../worldgen/road-oil.ts'
import {roadRadiator} from '../worldgen/road-cooling.ts'
import {roadElectricalPart} from '../worldgen/road-electrical.ts'
import {view} from '../inventory/access.ts'
import {quickOptions} from '../hud/quick-actions.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {roadWheelReach,roadWheelPoint} from '../inventory/road-wheel-service.ts'
import {roadPrototype} from '../worldgen/road-prototypes.ts'
import {commonFrame} from '../inventory/public.ts'

test('Actual private exact open road workshop maps distinct native components, real V operations, no fake access through hood',()=>{
 const {world:w,first:f,second:g}=roadElectricalFixture(['p','q']),s=w.store!,a=f.v,b=g.v
 roadWheelPart(s,a,'fl')!.durability=17;syncRoadWheelCondition(s,a);roadBrakePart(s,a)!.durability=29;roadOilFilter(s,a)!.durability=12;roadRadiator(s,b)!.durability=23;roadElectricalPart(s,b,'starter')!.durability=37;s.roadOil![a.id].engine=65.4;s.roadOil![a.id].oil=1649;s.roadCooling![b.id].coolant=2345
 assert.equal(roadElectricalServiceView(w,'p'),undefined);assert.ok(!quickOptions(w,'p',view(w,'p'),false).options.some(x=>x.id==='road-workshop'))
 grant(w,'p','tools_04');const donor=grant(w,'p','auto_08');donor.durability=95;refresh(w,'p')
 assert.ok(setRoadServicePanel(w,'p',a,a.revision,true));assert.ok(setRoadServicePanel(w,'q',b,b.revision,true));const av=roadElectricalServiceView(w,'p')!,bv=roadElectricalServiceView(w,'q')!;assert.equal(av.vehicle,a.id);assert.equal(bv.vehicle,b.id)
 const ar=roadWorkshopRows(a,av),br=roadWorkshopRows(b,bv),at=(key:string)=>ar.find(r=>r.key===key)!,bt=(key:string)=>br.find(r=>r.key===key)!
 assert.equal(ar.length,29+roadWindowSlots(a.kind).length+roadRearGlassSlots(a.kind).length);assert.equal(br.length,29+roadWindowSlots(b.kind).length+roadRearGlassSlots(b.kind).length);assert.equal(at('wheel-fl').value,17);assert.equal(bt('wheel-fl').value,100);assert.equal(at('brakes-front').value,29);assert.equal(at('brakes-rear').value,100);assert.equal(at('engine').value,65);assert.equal(at('oil').value,1649);assert.equal(at('fuel').maximum,roadPrototype(a.kind).tank);assert.equal(bt('radiator').value,23);assert.equal(bt('starter').value,37);assert.equal(bt('coolant').value,2345);assert.equal(at('oil-filter').value,12);assert.ok(!ar.some(r=>/lock/.test(r.key)));assert.ok(ar.filter(r=>r.key.startsWith('glass-')).every(r=>!r.actions));assert.ok(!at('wheel-fl').actions&&!at('brakes-front').actions&&at('body').actions?.includes('road-body'));assert.match(at('wheel-fl').detail,/Закройте/);assert.equal(roadWheelReach(w,'p',a),undefined)
 const menu=quickOptions(w,'p',view(w,'p'),false),open=menu.options.find(x=>x.id==='road-workshop')!;assert.deepEqual(open.action,{kind:'road-workshop',vehicle:a.id,revision:a.revision});assert.ok(menu.options.length<=6&&!menu.options.some(x=>x.id==='road-battery'));const electric=quickOptions(w,'p',view(w,'p'),false,{vehicle:a.id,section:'electrical'});assert.deepEqual(electric.options.map(x=>x.id),['road-service-back','road-battery','road-starter','road-belt','road-plugs','road-pump']);const oil=quickOptions(w,'p',view(w,'p'),false,{vehicle:a.id,section:'oil'}),replace=oil.options.find(x=>x.id==='road-oil-filter')!;assert.equal(replace.action?.kind,'item');assert.equal(replace.action?.kind==='item'&&replace.action.fields.option,av.oil!.replace)
 assert.equal(roadWorkshopRows(a,bv).length,0);assert.ok(!JSON.stringify(commonFrame(w)).includes('"workshop"'));assert.ok(!JSON.stringify(av.workshop).includes(roadWheelPart(s,a,'fl')!.id))
 const stale=a.revision;assert.ok(setRoadServicePanel(w,'p',a,stale,false));assert.equal(roadWorkshopRows(a,av).length,0);assert.equal(roadElectricalServiceView(w,'p'),undefined);assert.ok(!quickOptions(w,'p',view(w,'p'),false).options.some(x=>x.id==='road-workshop'));assert.ok(!setRoadServicePanel(w,'p',a,stale,true));Object.assign(w.players.p,roadWheelPoint(a,'fl'));assert.equal(roadWheelReach(w,'p',a),'fl');assert.ok(quickOptions(w,'p',view(w,'p'),false).options.some(r=>r.id==='road-wheel-replace'))
})
