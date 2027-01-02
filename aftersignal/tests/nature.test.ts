import assert from 'node:assert/strict'
import test from 'node:test'
import {natureFixture} from './nature-fixture.ts'
import {forageOffer,forageCycle,forageSource,validForage} from '../inventory/forage.ts'
import {calendarAt} from '../worldgen/solar.ts'
import {forageLimit,validForageRows} from '../inventory/forage-state.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {commonState,worldFrame} from '../inventory/public.ts'
import {fieldInsights} from '../characters/expertise.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {collapse} from '../survival/lifecycle.ts'
import {workTime} from '../characters/growth.ts'
type Fixture=ReturnType<typeof natureFixture>
const gather=(f:Fixture,id:string)=>roomOptions(f.w,id).find(o=>o.op==='forage-gather')!
const rows=(f:Fixture)=>Object.values(f.s.items).filter(v=>v.source?.startsWith('forage/'))
const finish=(f:Fixture,id:string)=>{const job=f.w.players[id].job;assert(job);f.w.t=Math.max(f.w.t,job.until);workRoom(f.w,id,false)}
test('Actual true forest legal source, level3 type/7 cycle, timed two-hero finite competition, shared restoration and original inventory identity',()=>{
 const f=natureFixture(),{w,s,source,expert,novice}=f,a=w.players[expert],b=w.players[novice]
 assert(!s.forage);assert.equal(rows(f).length,0)
 // The actual scenario starts 18:20: immediately before midnight the
 // replenishment boundary belongs to tomorrow, not elapsed-day index 1.
 const originalTick=w.t,start=w.geo!.calendarStart!;w.t=(1440-1100)*50-1
 const cal=calendarAt(forageCycle(source,w.t).next,start),hhmm=String(Math.floor(cal.minute/60)).padStart(2,'0')+':'+String(cal.minute%60).padStart(2,'0')
 assert(cal.dayOffset>=1);assert.equal(forageOffer(w,expert)!.tool,'Следующее пополнение: '+cal.date+' · '+hhmm)
 delete w.geo!.calendarStart;assert.equal(forageOffer(w,expert)!.tool,'Следующее пополнение: '+hhmm);w.geo!.calendarStart=start;w.t=originalTick
 const noviceOffer=forageOffer(w,novice)!;assert.equal(noviceOffer.label,'Собрать природный ресурс');assert.equal(noviceOffer.tool,undefined)
 b.skills.nature.level=3;assert.match(forageOffer(w,novice)!.label,/Грибы/);assert.equal(forageOffer(w,novice)!.tool,undefined);b.skills.nature.level=2
 const before=commonState(w);assert(!Object.hasOwn(before,'store')&&!Object.hasOwn(before,'insights'));assert.match(JSON.parse(worldFrame(w,expert)).insights.forage.label,/Грибы/);assert.equal(JSON.parse(worldFrame(w,novice)).insights.forage.label,noviceOffer.label)
 const expertOffer=gather(f,expert),peerOffer=gather(f,novice),exact=exactIntentOf(expertOffer);assert.equal(expertOffer.seconds,workTime(a,'nature',3000)/1000);assert(peerOffer.seconds>expertOffer.seconds)
 assert(useRoom(w,expert,exact));assert.equal(a.job!.until-a.job!.start,Math.ceil(expertOffer.seconds*20));assert(useRoom(w,novice,exactIntentOf(peerOffer)));assert(b.job)
 finish(f,expert);const first=rows(f)[0];assert(first&&rows(f).length===1&&first.definitionId===source.definition&&rootOf(s,first).owner===expert);assert.equal(first.count,1)
 const until=forageCycle(source,w.t).next;assert.equal(s.forage![source.key],until);assert.equal(a.skills.nature.xp,3)
 finish(f,novice);assert.equal(rows(f).length,1);assert.equal(b.skills.nature.xp,0);assert.equal(forageOffer(w,expert)!.reason,'Участок восстанавливается');assert(forageOffer(w,expert)!.tool);assert.equal(forageOffer(w,novice)!.tool,undefined)
 assert(useRoom(w,expert,exact)===false);assert.equal(rows(f).length,1)
 const actual=JSON.parse(JSON.stringify(w)),copy=restore(actual,w.region,f.scene);assert.equal(copy.store!.forage![source.key],until);assert.equal(copy.store!.items[first.id].source,first.source);assert(verify(copy.store!))
 w.t=until-1;assert(forageOffer(w,novice)!.reason);w.t=until;assert.equal(forageOffer(w,novice)!.reason,undefined);assert.notEqual(forageOffer(w,novice)!.subject,peerOffer.subject)
 assert(useRoom(w,novice,exactIntentOf(gather(f,novice))));finish(f,novice);const second=rows(f).find(v=>v.id!==first.id)!;assert(second&&second.source!==first.source&&rootOf(s,second).owner===novice);assert.equal(second.count,1);assert.equal(b.skills.nature.xp,3.6);assert.equal(rows(f).length,2);assert.equal(s.forage![source.key],until+source.period);assert(validForage(w)&&verify(s))
 console.log('ROTLINE_ACTUAL_NATURE_CYCLE '+JSON.stringify({key:source.key,mask:source.mask,first:first.id,second:second.id,sourceIDs:[first.source,second.source],until,next:s.forage![source.key],expertXP:a.skills.nature.xp,noviceXP:b.skills.nature.xp,privateType:true,competition:true,restart:true}))
})
test('Actual berries on distinct real cell, movement/death cancel, strict persisted source/cycle and bounded exhaustion',()=>{
 const f=natureFixture(['expert','novice'],'fresh_16'),{w,s,scene,source,expert,novice}=f,a=w.players[expert]
 assert(useRoom(w,expert,exactIntentOf(gather(f,expert))));workRoom(w,expert,true);assert(!a.job&&!s.forage&&rows(f).length===0)
 assert(useRoom(w,expert,exactIntentOf(gather(f,expert))));collapse(w,expert);assert(!a.job&&!s.forage&&rows(f).length===0)
 const peer=gather(f,novice);assert(peer&&!peer.reason);assert(useRoom(w,novice,exactIntentOf(peer)));finish(f,novice);const berry=rows(f)[0];assert.equal(berry.definitionId,'fresh_16');assert.equal(rootOf(s,berry).owner,novice)
 const prior=forageSource(scene,'212,34')!,n=forageCycle(prior,w.t).next;s.forage![prior.key]=n;assert(validForage(w))
 const saved=JSON.parse(JSON.stringify(w));const wrong=structuredClone(saved);wrong.store.forage[source.key]++;assert.throws(()=>restore(wrong,w.region,scene),/природного участка/)
 const forged=structuredClone(saved);forged.store.forage['999999,999999']=n;assert.throws(()=>restore(forged,w.region,scene),/природного участка/)
 const over=Object.fromEntries(Array.from({length:forageLimit+1},(_,i)=>[i+',0',1]));assert.equal(validForageRows(over),false)
 assert(validForageRows(undefined));assert.equal(validForageRows({'01,0':1}),false)
 // At the next exact berry cycle, the other still-active cell must not be
 // lost. If it has really expired by that boundary it is pruned only now.
 const until=s.forage![source.key],otherActive=n>until;w.t=until;assert(useRoom(w,novice,exactIntentOf(gather(f,novice))));finish(f,novice);assert.equal(rows(f).length,2)
 assert.equal(s.forage![prior.key],n>w.t?n:undefined);assert(validForage(w)&&verify(s))
 const distant={x:source.point.x+3,y:source.point.y,level:0};Object.assign(w.players[novice],distant);assert.equal(fieldInsights(w,novice).forage,undefined)
 console.log('ROTLINE_ACTUAL_NATURE_BERRIES '+JSON.stringify({key:source.key,first:berry.id,until,otherActive,otherRetained:Object.hasOwn(s.forage!,prior.key),movementCancel:true,deathCancel:true,forgedDenied:true,limit:forageLimit,distantAbsent:true}))
})
