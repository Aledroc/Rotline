import test from 'node:test'
import assert from 'node:assert/strict'
import {claimWorld} from './base-claim-fixture.ts'
import {beginInventory,advanceInventory,stopInventory,ref} from '../inventory/commands.ts'
import {grant,ground,rollDrops,updateCarry} from '../inventory/actors.ts'
import {bin,issue,move,verify,rootOf} from '../inventory/ledger.ts'
import type {Request,Thing} from '../inventory/model.ts'
import {restore} from '../persistence.ts'
import {findStoragePlacement} from '../inventory/storage.ts'
import {baseBoardAction} from '../inventory/base-claim.ts'
import {view} from '../inventory/access.ts'
import {change,planAt} from '../worldgen/scene.ts'
import {floorOf} from '../interiors/layout.ts'
import {waterSupply} from '../survival/conditions.ts'

test('Actual OSM home: ordinary physical board craft, one main + two posts, no overlap/system sites, exact ownership/revisions, physical water and restart',()=>{
 const {w,scene,homes}=claimWorld(['owner','peer']),s=w.store!,o=w.players.owner,p=w.players.peer
 const originalSites=structuredClone(w.sites),originalCampaign=structuredClone(w.campaign);s.base.water=9000
 const stock=ground(s,o,'Обычные доски'),plank=issue(s,stock,'build_01'),hammer=grant(w,'owner','tools_01'),nails=grant(w,'owner','build_06',2),peerHammer=grant(w,'peer','tools_01'),peerBoard=grant(w,'peer','home_11');rollDrops(w)
 let seq=0
 const req=(v:Thing,option:string,type:'UseItem'|'Craft'|'Retrieve'='UseItem'):Request=>({v:1,type,option,itemId:v.id,itemRev:v.rev,from:ref(bin(s,v.parent)!),commandId:'base-'+(++seq),inputSeq:seq})
 const finish=(id:string,r:Request)=>{const a=beginInventory(w,id,r);if(a)return a;const player=w.players[id];assert.ok(player.packing,id+' '+r.option);w.t=player.packing.until;return advanceInventory(w,id,false)!}
 const cancelled=req(hammer,'baseBoard','Craft');beginInventory(w,'owner',cancelled);assert.ok(o.packing?.craft);stopInventory(w,'owner');assert.ok(s.items[plank.id]);assert.equal(s.items[nails.id].count,2)
 const crafted=finish('owner',req(hammer,'baseBoard','Craft'));assert.equal(crafted.code,'OK');assert.ok(crafted.itemId);const board=s.items[crafted.itemId!];assert.equal(board.definitionId,'home_11');assert.equal(s.items[plank.id],undefined);assert.equal(s.items[nails.id],undefined);assert.ok(s.items[hammer.id]);if(rootOf(s,board).owner!=='owner')assert.equal(finish('owner',req(board,'','Retrieve')).code,'OK');assert.equal(rootOf(s,board).owner,'owner');updateCarry(w)
 const whereBefore={x:o.x,y:o.y,level:o.level};Object.assign(o,{x:w.sites[0].x,y:w.sites[0].y,level:w.sites[0].level??0});const protectedAttempt=baseBoardAction(w,'owner',board,'base-main');assert.match(protectedAttempt.code,/Общий выход|сюжетное здание/);Object.assign(o,whereBefore)
 assert.ok(findStoragePlacement(w,'owner','board'));const expected=homes[0].plan.id
 if(rootOf(s,peerBoard).owner!=='peer')assert.equal(finish('peer',req(peerBoard,'','Retrieve')).code,'OK');const blocked=finish('peer',req(peerBoard,'base-post'));assert.notEqual(blocked.code,'OK');assert.match(blocked.code,/главную базу/)
 const mainRequest=req(board,'base-main'),registered=finish('owner',mainRequest);assert.equal(registered.code,'OK',registered.message);assert.equal(beginInventory(w,'owner',mainRequest)?.code,'OK');const first=s.baseClaims![board.id];assert.equal(first.plan,expected);assert.equal(first.role,'main');assert.equal(first.owner,'owner');assert.equal(first.board,board.id);assert.equal(first.room,homes[0].room);assert.equal(first.bed,homes[0].bed);assert.equal(first.exit,homes[0].exit);assert.equal(board.storage?.kind,'board');assert.equal(board.bound,'mounted-base-board');assert.equal(s.roots[board.parent].object,'base-board');assert.equal(move(s,board,stock).code,'RESERVED');assert.deepEqual(w.sites,originalSites);assert.deepEqual(w.campaign,originalCampaign)
 assert.equal(view(w,'owner').baseClaims!.boards[board.id].own,true);assert.equal(view(w,'peer').baseClaims!.boards[board.id].own,false);const deny=finish('peer',req(board,'base-release'));assert.match(deny.code,/владелец/);assert.equal(s.baseClaims![board.id].owner,'owner');assert.ok(s.items[peerHammer.id])
 // Owner sees only actual local water; legacy campaign scalar and peer's
 // carried water do not enter the claimed floor/owner forecast.
 const baseline=baseBoardAction(w,'owner',board,'base-inspect');assert.equal(baseline.code,'');const baseLit=Number(baseline.message!.match(/воды ([\d.]+) л/)![1]);const water=grant(w,'owner','drink_01'),foreign=grant(w,'peer','drink_01');assert.ok(water.fluid&&foreign.fluid);const waterRoot=ground(s,o,'Общий запас дома'),stored=issue(s,waterRoot,'drink_01');assert.ok(stored.fluid);rollDrops(w);const ml=(water.fluid?.ml??0)+(stored.fluid?.ml??0);const note=finish('owner',req(board,'base-inspect'));assert.equal(note.code,'OK',note.message);assert.equal(Number(note.message.match(/воды ([\d.]+) л/)![1]),Number((baseLit+ml/1000).toFixed(2)));assert.equal(s.base.water,9000);assert.ok(waterSupply(w).baseMl===9000);assert.ok(s.items[foreign.id])
 // Actual world permissions: no second main, own next two posts on distinct
 // real households, no overlapping claim and no third post. The positions
 // here are native fixture setup; the separate browser gate uses real inputs.
 const allocate=()=>{const v=grant(w,'owner','home_11');if(rootOf(s,v).owner!=='owner')assert.equal(finish('owner',req(v,'','Retrieve')).code,'OK');return v}
 const duplicate=allocate();assert.notEqual(finish('owner',req(duplicate,'base-post')).code,'OK');assert.equal(rootOf(s,duplicate).owner,'owner')
 const posts:Thing[]=[]
 for(const home of homes.slice(1,3)){Object.assign(o,home.at);updateCarry(w);const b=posts.length?allocate():duplicate;assert.equal(finish('owner',req(b,'base-post')).code,'OK',home.plan.id);posts.push(b)}
 Object.assign(o,homes[3].at);updateCarry(w);const third=allocate();assert.match(finish('owner',req(third,'base-post')).code,/два поста/);assert.ok(s.items[third.id]);assert.equal(Object.keys(s.baseClaims!).length,3);assert.ok(verify(s))
 const saved=restore(structuredClone(w),w.region,scene);assert.deepEqual(saved.store!.baseClaims,s.baseClaims);assert.equal(saved.store!.items[board.id].storage?.wall,board.storage.wall);assert.ok(verify(saved.store!));assert.deepEqual(saved.sites,originalSites)
 Object.assign(o,homes[0].at);updateCarry(w);assert.match(finish('owner',req(board,'base-release')).code,/Сначала снимите/)
 for(const [i,b] of posts.entries()){Object.assign(o,homes[i+1].at);updateCarry(w);assert.equal(finish('owner',req(b,'base-release')).code,'OK');assert.ok(s.items[b.id]&&!b.bound&&!b.storage)}
 Object.assign(o,homes[0].at);updateCarry(w);const released=finish('owner',req(board,'base-release'));assert.equal(released.code,'OK');assert.ok(s.items[board.id]&&!board.bound&&!board.storage);assert.equal(s.baseClaims,undefined);assert.ok(verify(s));assert.equal(s.base.water,9000)
 console.log('ROTLINE_ACTUAL_BASE_FOUNDATION '+JSON.stringify({main:first,posts:posts.map(v=>v.id),physicalBoard:board.id,waterMl:ml,actualHome:expected,exactRestart:true,releasedSame:true}))
})
