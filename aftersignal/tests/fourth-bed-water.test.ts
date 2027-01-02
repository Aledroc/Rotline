import test from 'node:test'
import assert from 'node:assert/strict'
import {settledWaterFixture} from './fourth-bed-water-fixture.ts'
import {giveRescueWater,rescueAt,rescueWaterDay,rescueWaterOffer,fourthBedSpeech} from '../community/fourth-bed.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {commonState,worldFrame} from '../inventory/public.ts'
import {touch,verify,rootOf} from '../inventory/ledger.ts'
import {day} from '../characters/growth.ts'
import {calendarAt,scenarioCalendarStart} from '../worldgen/solar.ts'
import {restore} from '../persistence.ts'
import {clear,visible,type World} from '../sim.ts'
import {baseBoardAction} from '../inventory/base-claim.ts'
import {distance} from '../worldgen/spatial.ts'
const op=(w:World,id:string)=>roomOptions(w,id).find(v=>v.op==='fourth-water')!
test('actual settled NPC: exact finite own potable gift, simultaneous donor and cancel, calendar need, damaged claim and saved trust',()=>{
 const f=settledWaterFixture(['a','b']),{w,s,scene,npc,owner,peer,aWater,bWater,board,aAt,bAt}=f,a=w.players[owner],b=w.players[peer]
 const originalItems=Object.keys(s.items),base=s.base.water,market=s.market!.relation,memory=()=>rescueAt(w)!.water!
 const own=JSON.parse(worldFrame(w,owner)).fourthBed.water,other=JSON.parse(worldFrame(w,peer)).fourthBed.water
 assert.ok(own.subject.includes('/'+aWater.id+'/')&&!own.subject.includes('/'+bWater.id+'/'));assert.ok(other.subject.includes('/'+bWater.id+'/')&&!other.subject.includes('/'+aWater.id+'/'))
 assert.equal('fourthBed' in commonState(w).campaign,false);Object.assign(b,{x:bAt.x+3,y:bAt.y+3});assert.equal(JSON.parse(worldFrame(w,peer)).fourthBed?.water,undefined);Object.assign(b,bAt)
 assert.ok(!op(w,owner).reason&&!op(w,peer).reason)
 const old=exactIntentOf(op(w,owner));touch(s,aWater);assert.equal(useRoom(w,owner,old),false);assert.equal(aWater.fluid!.ml,500)
 aWater.fluid!.quality=20;touch(s,aWater);assert.match(op(w,owner).reason!,/чистой питьевой воды/);assert.match(giveRescueWater(w,owner,op(w,owner).subject),/чистой питьевой воды/);assert.equal(aWater.fluid!.ml,500);aWater.fluid!.quality=100;touch(s,aWater)
 assert.ok(useRoom(w,owner,exactIntentOf(op(w,owner))));assert.ok(a.job);workRoom(w,owner,true);assert.equal(a.job,undefined);assert.equal(aWater.fluid!.ml,500);assert.equal(npc.water,undefined)
 // Both real profiles submit exact current context; the first completed
 // gift changes one real record and invalidates the other job without debit.
 assert.ok(useRoom(w,owner,exactIntentOf(op(w,owner))));assert.ok(useRoom(w,peer,exactIntentOf(op(w,peer))))
 const job=w.players[owner].job!;w.t=job.until;assert.ok(workRoom(w,owner,false));assert.ok(workRoom(w,peer,false));assert.equal(aWater.fluid,undefined);assert.equal(bWater.fluid!.ml,500)
 assert.equal(memory().trust,2);assert.equal(memory().by,a.profile.call);const first=memory().at;assert.equal(s.items[aWater.id],aWater);assert.equal(op(w,peer).reason,'Сегодня питьевая вода уже принята');assert.equal(op(w,owner).reason,'Сегодня питьевая вода уже принята')
 assert.match(giveRescueWater(w,peer,op(w,peer).subject),/уже принята/);assert.equal(bWater.fluid!.ml,500)
 const saved=restore(structuredClone(w),w.region,scene);assert.deepEqual(rescueAt(saved)!.water,memory());assert.equal(saved.store!.items[aWater.id].fluid,undefined);assert.equal(saved.store!.items[bWater.id].fluid!.ml,500)
 for(const p of Object.values(saved.players))p.online=true
 assert.equal(rescueWaterOffer(saved,peer,rescueAt(saved)!)?.reason,'Сегодня питьевая вода уже принята')
 const prevDay=rescueWaterDay(w),clock=calendarAt(w.t,w.geo?.calendarStart??scenarioCalendarStart),midnight=w.t+(1440-clock.minute)*50-w.t%50;assert.equal(rescueWaterDay(w,midnight-1),prevDay);assert.equal(rescueWaterDay(w,midnight),prevDay+1);w.t+=day;assert.equal(rescueWaterDay(w),prevDay+1);assert.equal(rescueWaterOffer(w,peer,npc)!.needMl,500)
 const health=board.durability;board.durability=0;touch(s,board);assert.match(op(w,peer).reason!,/Убежище/);assert.equal(bWater.fluid!.ml,500);board.durability=health;touch(s,board)
 // A separate legitimate current save branch: owner physically releases
 // the real same board via the existing base transaction while the peer's
 // gift is pending. No forged invalid ledger or reconstructed ownership.
 const removed=restore(structuredClone(w),w.region,scene),rs=removed.store!,rb=rs.items[board.id];for(const p of Object.values(removed.players))p.online=true
 assert.ok(useRoom(removed,peer,exactIntentOf(op(removed,peer))));const where=rootOf(rs,rb).where!,stand=[.65,.85,1.05,1.25].flatMap(radius=>Array.from({length:16},(_,i)=>({x:where.x+radius*Math.cos(i*Math.PI/8),y:where.y+radius*Math.sin(i*Math.PI/8),level:0}))).find(q=>clear(removed,q)&&distance(q,where)<=1.4&&visible(removed,q,where,false));assert.ok(stand)
 Object.assign(removed.players[owner],stand);assert.equal(baseBoardAction(removed,owner,rb,'base-release').code,'');assert.equal(rs.baseClaims?.[board.id],undefined);removed.t=removed.players[peer].job!.until;assert.ok(workRoom(removed,peer,false));assert.equal(rs.items[bWater.id].fluid!.ml,500);assert.equal(rescueAt(removed)!.water!.at,first);assert.match(fourthBedSpeech(removed,peer),/Убежище/);assert.ok(verify(rs))
 assert.ok(useRoom(w,peer,exactIntentOf(op(w,peer))));w.t=w.players[peer].job!.until;assert.ok(workRoom(w,peer,false));assert.equal(bWater.fluid,undefined);assert.equal(memory().trust,4);assert.ok(memory().at>first);assert.equal(memory().by,b.profile.call)
 assert.equal(s.base.water,base);assert.equal(s.market!.relation,market);assert.deepEqual(Object.keys(s.items),originalItems);assert.ok(verify(s))
 console.log('ROTLINE_NPC_WATER_FOCUS '+JSON.stringify({plan:f.home.id,bed:npc.target!.bed,ownerBottle:aWater.id,peerBottle:bWater.id,mlEach:500,trust:[2,4],day:[prevDay,rescueWaterDay(w)],sameBottle:true,private:true,baseUnchanged:true,marketUnchanged:true,concurrent:true,cancel:true,restart:true}))
})
