import test from 'node:test'
import assert from 'node:assert/strict'
import {actualRainWorld} from './large-rain-fixture.ts'
import {beginInventory,advanceInventory,stopInventory,ref} from '../inventory/commands.ts'
import {rootOf,bin,move,mass,pour,verify} from '../inventory/ledger.ts'
import {personal,updateCarry,rollDrops} from '../inventory/actors.ts'
import {largeCatchMl,collectRain,largeRainPlacement,cleanLargeRain,redeployLargeRain} from '../inventory/rain-collector.ts'
import {restore} from '../persistence.ts'
import {nourishment} from '../inventory/care.ts'
import type {Request,Thing} from '../inventory/model.ts'
test('Native OSM 2m² collector: physical tank and frame reservations, exact rain/limited tank/overflow, maintenance, shared pour & restart/fold without duplication',()=>{
 const {w,s,scene,actor,at,peer,chosen,stock,metal,boards,tarp,screen,tube,seal,nails,hammer,bottle,filter,bucket}=actualRainWorld(['owner','peer']);const partner=w.players.peer
 let i=0;const cmd=(type:Request['type'],v:Thing,option='',more:Partial<Request>={}):Request=>({v:1,type,itemId:v.id,itemRev:v.rev,from:ref(bin(s,v.parent)!),...(option?{option}:{}),commandId:'large-rain-'+(++i),inputSeq:i,...more});const finish=(id:string,q:Request)=>{const a=beginInventory(w,id,q);if(a)return a;w.t=w.players[id].packing!.until;return advanceInventory(w,id,false)!}
 const make=finish('owner',cmd('Craft',hammer,'rainTank'));assert.equal(make.code,'OK',make.message);const tank=s.items[make.itemId!];assert.equal(tank.definitionId,'camp_15');assert.ok(rootOf(s,tank).owner==='owner'||rootOf(s,tank).kind==='ground');for(const v of [...metal,tube,seal])assert.equal(s.items[v.id],undefined)
 if(rootOf(s,tank).owner==='owner')assert.equal(finish('owner',cmd('Drop',tank,'',{count:1})).code,'OK');assert.equal(rootOf(s,tank).kind,'ground');assert.equal(mass(s,tank),7500)
 const savedAt={...at};Object.assign(actor,{x:w.sites[0].x,y:w.sites[0].y,level:0});assert.equal(largeRainPlacement(w,'owner'),undefined);Object.assign(actor,savedAt);updateCarry(w)
 const cancel=cmd('Craft',tank,'rainFrame');beginInventory(w,'owner',cancel);assert.ok(actor.packing?.craft?.rain);stopInventory(w,'owner');assert.ok(s.items[tarp.id]&&s.items[screen.id]&&s.items[boards[0].id]);assert.equal(Boolean(tank.rainFrame),false)
 const built=finish('owner',cmd('Craft',tank,'rainFrame'));assert.equal(built.code,'OK',built.message);assert.equal(built.itemId,tank.id);assert.equal(mass(s,tank),11000);assert.ok(tank.rainFrame);assert.ok(!s.items[tarp.id]&&!s.items[screen.id]&&!s.items[boards[0].id]&&!s.items[boards[1].id]&&!s.items[nails.id]);const root=rootOf(s,tank);assert.ok(root.rain?.yaw!==undefined);assert.equal(root.rain.sampled,w.t)
 assert.equal(largeCatchMl(1),1600);assert.ok(Math.abs(largeCatchMl(1,100)-160)<1e-8);assert.equal(largeCatchMl(10,50),8800)
 const t=w.t,rev=s.rev;w.t=t+100;collectRain(w,root);assert.equal(s.rev,rev);assert.equal(Boolean(tank.fluid),false);w.t=t+500;collectRain(w,root,true);assert.equal(Number(tank.fluid!.ml),1600);assert.equal(Number(tank.fluid!.quality),45);const after=s.rev;collectRain(w,root);assert.equal(s.rev,after)
 w.settlement.day={tempC:20,rain:0};w.t+=500;collectRain(w,root,true);assert.equal(Number(tank.fluid!.ml),1600);w.settlement.day={tempC:-3,rain:1};w.t+=500;collectRain(w,root,true);assert.equal(Number(tank.fluid!.ml),1600)
 w.settlement.day={tempC:20,rain:1};for(let k=0;k<110;k++){w.t+=500;collectRain(w,root,true)}assert.equal(Number(tank.fluid!.ml),80000);assert.ok(tank.rainFrame!.overflowMl>0);const dirty=tank.rainFrame!.dirt;assert.ok(dirty>50);const quality=tank.fluid!.quality,spill=tank.rainFrame!.overflowMl,filterCondition=filter.durability;assert.match(nourishment(w,'peer',filter,tank)??'',/переносную тару/);assert.equal(Number(filter.durability),filterCondition);assert.equal(Number(tank.fluid!.quality),quality);assert.equal(cleanLargeRain(w,'owner',tank),'');assert.equal(Number(tank.rainFrame!.dirt),0);assert.equal(Number(tank.fluid!.quality),quality)
 assert.equal(pour(s,tank,bottle,500),'');assert.equal(Number(bottle.fluid!.quality),45);assert.equal(nourishment(w,'peer',filter,bottle),'');assert.equal(Number(bottle.fluid!.quality),100);assert.equal(Number(tank.fluid!.ml),79500);assert.equal(Number(tank.rainFrame!.overflowMl),spill)
 const restored=restore(structuredClone(w),w.region,scene),r=restored.store!.items[tank.id];assert.deepEqual(r.rainFrame,tank.rainFrame);assert.deepEqual(r.fluid,tank.fluid);assert.deepEqual(rootOf(restored.store!,r).rain,root.rain);assert.ok(verify(restored.store!))
 // Emptying a real tank can require several trips. The ordinary ledger
 // transfer still uses capacity/physical IDs; this fixture transfers actual
 // remaining liquid to real separate vessels, then folds the same assembly.
 for(let left:number=tank.fluid!.ml;left>0;){const b=issueEmptyBucket(s,stock);const take=Math.min(10000,left);assert.equal(pour(s,tank,b,take),'');left-=take}
 assert.equal(Boolean(tank.fluid),false);assert.equal(move(s,tank,personal(s,'owner','hands')).code,'');assert.equal(root.rain,undefined);assert.ok(tank.rainFrame);rollDrops(w);updateCarry(w);const prior=tank.id;assert.equal(redeployLargeRain(w,'owner',tank),'');assert.equal(tank.id,prior);assert.equal(Number(tank.rainFrame!.overflowMl),spill);assert.equal(Object.values(s.items).filter(v=>v.definitionId==='camp_15').length,1);assert.ok(verify(s))
 console.log('ROTLINE_ACTUAL_LARGE_RAIN '+JSON.stringify({region:w.region,tank:prior,cleanMm:1600,maxMl:80000,overflowMl:spill,dirty,qualityBefore:quality,filtered:bottle.fluid!.quality,exactRestart:true,reused:true}))
})
import {issue} from '../inventory/ledger.ts'
function issueEmptyBucket(s:Parameters<typeof issue>[0],root:Parameters<typeof issue>[1]){return issue(s,root,'camp_07')}
