import test from 'node:test'
import assert from 'node:assert/strict'
import {actualSolarWorld,midday} from './base-solar-fixture.ts'
import {beginInventory,advanceInventory,stopInventory,ref} from '../inventory/commands.ts'
import {rootOf,bin,move,verify,touch} from '../inventory/ledger.ts'
import {personal,updateCarry,rollDrops} from '../inventory/actors.ts'
import {advanceSolar,sampleSolar,solarPlacement,useSolar} from '../inventory/solar-panel.ts'
import {solarPowerRoot,solarWatts,solarMaxW} from '../inventory/solar-panel-state.ts'
import {restore} from '../persistence.ts'
import type {Request,Thing} from '../inventory/model.ts'

test('Native OSM solar: true daylight & shade, exact shared physical block, finite Wh, weather/grime/snow maintenance and safe restart/fold',()=>{
 const {w,s,scene,actor,at,peer,chosen,shaded,sample,panel,block}=actualSolarWorld(['owner','peer']);const partner=w.players.peer
 const base=structuredClone(s.base),campaign=w.charge
 let i=0;const cmd=(type:Request['type'],v:Thing,option='',more:Partial<Request>={}):Request=>({v:1,type,itemId:v.id,itemRev:v.rev,from:ref(bin(s,v.parent)!),...(option?{option}:{}),commandId:'base-solar-'+(++i),inputSeq:i,...more});const finish=(id:string,q:Request)=>{const a=beginInventory(w,id,q);if(a)return a;w.t=w.players[id].packing!.until;return advanceInventory(w,id,false)!}
 const bright=sample(chosen),shadow=sample(shaded);assert.ok(bright.watts>175&&shadow.shade>0&&shadow.watts<bright.watts*.8);assert.equal(solarWatts(.9,0,0,0,0,100),180);assert.equal(solarWatts(0,0,0,0,0,100),0)
 Object.assign(actor,{x:w.sites[0].x,y:w.sites[0].y,level:0});assert.equal(solarPlacement(w,'owner'),undefined);Object.assign(actor,at)
 const deploy=finish('owner',cmd('UseItem',panel,'solar-deploy'));assert.equal(deploy.code,'OK',deploy.message);const root=rootOf(s,panel);assert.ok(root.solar);assert.equal(root.solar!.watts,solarMaxW);assert.equal(root.solar!.sampled,w.t)
 const blocked=finish('owner',cmd('Retrieve',panel,'',{count:1}));assert.notEqual(blocked.code,'OK');assert.equal(move(s,panel,personal(s,'owner','hands')).code,'RESERVED')
 // Actual peer position is recalculated from deployed panel if the source
 // fixture's original placement changed due to the other person's stock.
 assert.ok(Math.hypot(partner.x-root.where!.x,partner.y-root.where!.y)<=1.4)
 const stale=cmd('UseItem',panel,'solar-attach',{other:ref(block)}),pending=cmd('UseItem',panel,'solar-attach',{other:ref(block)});beginInventory(w,'peer',pending);assert.ok(partner.packing);stopInventory(w,'peer');assert.equal(rootOf(s,block).owner,'peer');assert.equal(s.roots[solarPowerRoot(root.id)],undefined)
 assert.equal(finish('peer',stale).code,'OK');assert.equal(block.parent,solarPowerRoot(root.id));assert.equal(block.charge,100);assert.equal(root.solar!.pendingWh,0);assert.equal(finish('peer',{...stale,commandId:'old-solar-revision',inputSeq:++i}).code,'STALE_CONTAINER')
 assert.notEqual(finish('peer',cmd('UseItem',panel,'solar-fold')).code,'OK');assert.equal(move(s,block,personal(s,'peer','hands')).code,'RESERVED')
 const first=block.charge,step=root.solar!.watts,started=w.t,pendingBefore=root.solar!.pendingWh;w.t+=100;advanceSolar(w,root);assert.equal(block.charge,first);w.t=started+500;advanceSolar(w,root,true);assert.ok(Math.abs(block.charge-first-pendingBefore-step*.9*500/3000)<1e-8,'The already accrued pre-window Wh plus exactly 500 new ticks');const gain=block.charge-first;advanceSolar(w,root);assert.equal(block.charge,first+gain)
 w.settlement.day={tempC:22,rain:1};sampleSolar(w,root,panel);assert.ok(root.solar!.watts<solarMaxW*.3);const storm=root.solar!.watts
 // Native weather override explicitly tests actual snow, not a forecast.
 w.settlement.day={tempC:-3,rain:1};sampleSolar(w,root,panel);for(let n=0;n<10;n++){w.t+=300;advanceSolar(w,root,true)}assert.ok(root.solar!.snow>14);const snow=root.solar!.snow;assert.ok(root.solar!.watts<storm);assert.ok(panel.dirt>0);const dirty=panel.dirt
 assert.equal(useSolar(w,'owner',panel,'solar-clean'),'');assert.equal(panel.dirt,0);assert.equal(root.solar!.snow,0)
 w.settlement.day={tempC:22,rain:0};w.t=midday+72000;sampleSolar(w,root,panel);root.solar!.sampled=w.t;root.solar!.published=w.t;block.charge=599;touch(s,block);w.t+=300;advanceSolar(w,root,true);assert.equal(block.charge,600)
 // Move the real game clock forward to the next midnight with no
 // artificial accrued time in between; night is zero and never charges.
 w.t=midday+72000+36000;sampleSolar(w,root,panel);assert.equal(root.solar!.watts,0);root.solar!.sampled=w.t;root.solar!.published=w.t;block.charge=500;touch(s,block);w.t+=300;advanceSolar(w,root,true);assert.equal(block.charge,500)
 assert.deepEqual(s.base,base);assert.equal(w.charge,campaign);assert.ok(verify(s));const restored=restore(structuredClone(w),w.region,scene),r=restored.store!.items[panel.id],b=restored.store!.items[block.id];assert.equal(b.parent,solarPowerRoot(root.id));assert.equal(b.charge,500);assert.deepEqual(rootOf(restored.store!,r).solar,root.solar);assert.ok(verify(restored.store!))
 const detach=finish('peer',cmd('UseItem',panel,'solar-detach'));assert.equal(detach.code,'OK',detach.message);assert.equal(block.charge,500);assert.equal(rootOf(s,block).kind,'ground');assert.equal(s.roots[solarPowerRoot(root.id)],undefined)
 assert.equal(finish('owner',cmd('UseItem',panel,'solar-fold')).code,'OK');assert.equal(root.solar,undefined);assert.equal(panel.bound,undefined);assert.equal(finish('owner',cmd('Retrieve',panel,'',{count:1})).code,'OK');assert.equal(rootOf(s,panel).owner,'owner');assert.ok(verify(s));rollDrops(w);updateCarry(w)
 console.log('ROTLINE_ACTUAL_BASE_SOLAR '+JSON.stringify({region:w.region,panel:panel.id,block:block.id,brightW:bright.watts,physicalShadowW:shadow.watts,shadowFraction:shadow.shade,stormW:storm,actualGainWh:gain-pendingBefore,previousPendingWh:pendingBefore,actualTicks:500,snow,dirty,maxWh:600,nightW:0,exactRestart:true,releasedSameIds:true,campaignUnchanged:true}))
})
