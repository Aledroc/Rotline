import assert from 'node:assert/strict'
import test from 'node:test'
import {sportsReliefFixture} from './sports-relief-fixture.ts'
import {profiles,draw,usableTable,chance,profileOf} from '../inventory/profiles.ts'
import {materialize,sections,rolledItem} from '../interiors/supplies.ts'
import {children,addRoot,rootOf,verify,bin,limits} from '../inventory/ledger.ts'
import {onFoot} from '../inventory/actors.ts'
import {beginInventory,advanceInventory,ref} from '../inventory/commands.ts'
import {definition} from '../inventory/catalog.ts'
import {restore} from '../persistence.ts'
import {ageStock} from '../inventory/climate.ts'
import {syncFixtureStock} from '../inventory/fixture-stock.ts'
import type {Request} from '../inventory/model.ts'
let n=0
test('Actual sports_centre finite role stock: existing storage, original history/seed, real water consumption, legacy saved stock and peer/restart exact',()=>{
 const {world:w,scene,plan,f,v,owner,partner,ctx,expected,former}=sportsReliefFixture(['a','b']),s=w.store!
 assert.equal(profileOf(f,v),'sports_relief');assert.ok(usableTable(profiles.sports_relief));for(const g of profiles.sports_relief.choices)for(const id of g.ids)assert.ok(['drink','carry','guard','wash'].includes(definition(id).tag))
 assert.equal(chance(profiles.sports_relief,{history:'looted',closed:true}),.8*.8);assert.equal(chance(profiles.sports_relief,{history:'looted',closed:false}),.8*.3)
 assert.deepEqual(draw(s.seed,v.id,'sports_relief',ctx),expected);assert.ok(draw(s.seed,v.id,'sports_relief',{...ctx,maxMass:0,maxLength:0}).every(x=>x===null))
 // Recreate the exact old materialize shape for this same previously generic
 // physical fixture in an isolated old save: original profile and native
 // seeded draw, IDs, physical contents and root revisions must remain.
 const old=restore(JSON.parse(JSON.stringify(w)),w.region,scene),os=old.store!;let rows=draw(os.seed,v.id,former,ctx)
 for(let i=0;!rows.some(Boolean)&&i<64;i++){os.seed='old-sports-relief-'+i;rows=draw(os.seed,v.id,former,ctx)}assert.ok(rows.some(Boolean))
 const oldRoots=sections(v).map(({name,ms},i)=>addRoot(os,'sec/'+v.id+'/'+i,'furniture',v.name+' · '+name,{capacityMl:ctx.volume,lengthMm:ctx.maxLength,maxLoadG:ctx.maxMass,object:v.id,where:onFoot(v.face),searchMs:ms,opened:false,open:false,slot:i.toString()}))
 os.searched[v.id]=oldRoots.map(r=>r.id);for(const [i,row] of rows.entries()){const r=oldRoots[Math.min(i,oldRoots.length-1)];if(row)rolledItem(os,r,row,0);else (r.misses??=[]).push(i)}
 oldRoots.forEach(r=>{r.profile=former;r.tableVersion=2;ageStock(old,r)});os.history[plan.building]=plan.history
 const before=JSON.stringify({roots:oldRoots,items:oldRoots.flatMap(r=>children(os,r)),serial:os.serial,revision:os.rev});assert.deepEqual(materialize(old,f,v),oldRoots)
 assert.equal(JSON.stringify({roots:oldRoots,items:oldRoots.flatMap(r=>children(os,r)),serial:os.serial,revision:os.rev}),before);assert.ok(verify(os))
 // New unsearched actual fixture now uses the role table while the rest of
 // the world and the original draw constraints/section semantics stay.
 const roots=materialize(w,f,v),stock=roots.flatMap(r=>children(s,r)),water=stock[0],gear=stock[1]
 assert.ok(roots.every(r=>r.profile==='sports_relief'&&r.tableVersion===2&&limits(s,r)===''));assert.deepEqual(stock.map(x=>[x.definitionId,x.count]),expected.map(x=>[x.id,x.count]));assert.equal(water.definitionId,'drink_01');assert.equal(water.fluid!.ml,500);assert.equal(water.fluid!.quality,100);assert.equal(s.history[plan.building],plan.history)
 roots.forEach(r=>{r.open=true;r.opened=true});syncFixtureStock(w,v.id,true)
 const retrieve=(id:string,item:typeof water)=>{const c:Request={v:1,type:'Retrieve',from:ref(bin(s,item.parent)!),itemId:item.id,itemRev:item.rev,count:item.count,commandId:'sport-'+(++n),inputSeq:n};assert.equal(beginInventory(w,id,c),undefined);w.t=w.players[id].packing!.until;assert.equal(advanceInventory(w,id,false)!.code,'OK');assert.equal(rootOf(s,item).owner,id)}
 retrieve(owner,water);assert.ok(!roots.flatMap(r=>r.contents).includes(water.id));retrieve(partner,gear);assert.ok(roots.every(r=>!r.contents.length));assert.ok(w.geo!.changes[v.id].empty)
 const c:Request={v:1,type:'UseItem',from:ref(bin(s,water.parent)!),itemId:water.id,itemRev:water.rev,commandId:'sport-'+(++n),inputSeq:n};assert.equal(beginInventory(w,owner,c),undefined);w.t=w.players[owner].packing!.until;assert.equal(advanceInventory(w,owner,false)!.code,'OK');assert.equal(water.fluid!.ml,400);assert.equal(w.players[owner].water,84);assert.equal(beginInventory(w,owner,c)?.code,'OK');assert.equal(water.fluid!.ml,400)
 const beforeRepeat=s.serial;assert.deepEqual(materialize(w,f,v),roots);assert.equal(s.serial,beforeRepeat);assert.ok(roots.every(r=>!r.contents.length));assert.ok(verify(s))
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene),ss=saved.store!;assert.equal(ss.items[water.id].fluid!.ml,400);assert.equal(rootOf(ss,ss.items[water.id]).owner,owner);assert.equal(rootOf(ss,ss.items[gear.id]).owner,partner);assert.ok(materialize(saved,f,v).every(r=>!r.contents.length));assert.ok(saved.geo!.changes[v.id].empty&&verify(ss))
 console.log('ROTLINE_REAL_SPORTS_RELIEF '+JSON.stringify({plan:f.id,fixture:v.id,history:plan.history,stock:stock.map(x=>[x.id,x.definitionId]),physicalWaterMl:[500,400],trueWaterGain:4,legacyProfile:former,legacyStock:oldRoots.flatMap(r=>r.contents),unchangedOld:true,empty:true,restart:true}))
})
