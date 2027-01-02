import test from 'node:test'
import assert from 'node:assert/strict'
import {outdoorCampFixture} from './outdoor-camp-fixture.ts'
import {beginInventory,advanceInventory,stopInventory,ref} from '../inventory/commands.ts'
import {baseBoardAction} from '../inventory/base-claim.ts'
import {campAreaClear,prepareCamp} from '../inventory/camp-claim.ts'
import {campBound,campKit,campCorners,campSize,campStatus} from '../inventory/camp-claim-shape.ts'
import {validBaseClaims} from '../inventory/base-claim-state.ts'
import {capacity,bin,move,rootOf,verify} from '../inventory/ledger.ts'
import {personal,refresh,rollDrops} from '../inventory/actors.ts'
import {deployTent,foldTent} from '../inventory/tent.ts'
import {restore} from '../persistence.ts'
import {view} from '../inventory/access.ts'
import {around,distance} from '../worldgen/spatial.ts'
import {lerp} from '../worldgen/shape.ts'
import {traversable} from '../worldgen/scene.ts'
import {profiles} from '../inventory/profiles.ts'
import {catalog} from '../inventory/catalog.ts'
import type {Request,Thing} from '../inventory/model.ts'

test('Actual Vaduz outdoor claim: finite common physical craft, same assets, complete native geometry, no overlap, owner/revisions, degraded restart and release',()=>{
 const f=outdoorCampFixture(['owner','peer']),{w,scene,at,peer,tent,crate,stock,plank,hatchet,hammer,peerKit}=f,s=w.store!,a=w.players.owner,b=w.players.peer,sites=structuredClone(w.sites),campaign=structuredClone(w.campaign)
 assert.equal([...catalog.keys()].at(-1),campKit);assert.ok(Object.values(profiles).every(p=>p.choices.every(c=>!c.ids.includes(campKit))),'new craft-only kit does not change original seeded loot')
 assert.equal(capacity(crate),65000);assert.ok(campAreaClear(scene,f.plan.camp.bounds));const road=scene.map.roads.find(r=>!r.tunnel&&(r.foot||r.vehicle))!,building=scene.map.plans.find(p=>p.level===0)!
 assert.ok(!campAreaClear(scene,around(lerp(road.a,road.b,.5),1.6)));assert.ok(!campAreaClear(scene,around(building.anchor,1.6)));assert.ok(!campAreaClear(scene,around(scene.map.spawn[0],1.6)))
 let seq=0
 const req=(v:Thing,option:string,type:'UseItem'|'Craft'|'Retrieve'='UseItem'):Request=>({v:1,type,option,itemId:v.id,itemRev:v.rev,from:ref(bin(s,v.parent)!),commandId:'camp-'+(++seq),inputSeq:seq})
 const finish=(id:string,r:Request)=>{const x=beginInventory(w,id,r);if(x)return x;assert.ok(w.players[id].packing);w.t=w.players[id].packing!.until;return advanceInventory(w,id,false)!}
 beginInventory(w,'owner',req(hatchet,'campStakes','Craft'));assert.ok(a.packing?.craft);stopInventory(w,'owner');assert.ok(s.items[plank.id])
 const made=finish('owner',req(hatchet,'campStakes','Craft'));assert.equal(made.code,'OK',made.message);const kit=s.items[made.itemId!];assert.equal(kit.definitionId,campKit);assert.equal(s.items[plank.id],undefined);assert.ok(s.items[hatchet.id]&&s.items[hammer.id]);if(rootOf(s,kit).owner!=='owner')assert.equal(finish('owner',req(kit,'','Retrieve')).code,'OK')
 // Actual target disappearance during timed mounting: no new pair/claim, no
 // consumed kit or hammer wear. Fold through the existing physical action.
 const hammerCondition=hammer.durability;beginInventory(w,'owner',req(kit,'base-main'));assert.equal(a.packing?.camp?.camp.tent,tent.id);assert.equal(foldTent(w,'peer',tent),'');w.t=a.packing!.until;const denied=advanceInventory(w,'owner',false)!;assert.notEqual(denied.code,'OK');assert.ok(!kit.bound&&!s.baseClaims);assert.equal(hammer.durability,hammerCondition)
 // Same tent physically retrieved and deployed again with the original
 // actual clear placement. Isolated focused setup uses existing ledger.
 assert.equal(move(s,tent,personal(s,'owner','hands')).code,'');Object.assign(a,f.deployAt);a.motion.yaw=0;refresh(w,'owner');assert.equal(deployTent(w,'owner',tent),'');Object.assign(a,at);refresh(w,'owner');rollDrops(w)
 const planned=prepareCamp(w,'owner').plan;assert.ok(planned);assert.equal(planned.camp.tent,tent.id)
 const legal=finish('owner',req(kit,'base-main'));assert.equal(legal.code,'OK',legal.message);const claim=s.baseClaims![kit.id];assert.ok(claim.camp);assert.deepEqual(claim.camp,planned.camp);const root=rootOf(s,kit);assert.equal(root.object,'base-board');assert.equal(kit.bound,campBound);assert.equal(campCorners(claim.camp.bounds).length,4);assert.equal(move(s,kit,personal(s,'peer','hands')).code,'RESERVED')
 assert.deepEqual(campStatus(s,claim.camp),{tent:true,crate:true});assert.equal(w.drops.find(v=>v.id===root.id)?.camp,claim.camp.bounds);assert.equal(view(w,'peer').baseClaims!.boards[kit.id].own,false)
 assert.match(finish('peer',req(peerKit,'base-main')).code,/уже/);assert.match(finish('peer',req(kit,'base-release')).code,/владелец/);assert.match(baseBoardAction(w,'owner',kit,'base-inspect').message!,/Лагерь готов/)
 // Claim itself does not obstruct movement or make the tent/crate invulnerable.
 const corners=campCorners(claim.camp.bounds);assert.ok(corners.every((p,i)=>traversable(scene,w,p,corners[(i+1)%4],'walk')))
 const saved=restore(structuredClone(w),w.region,scene);assert.deepEqual(saved.store!.baseClaims,s.baseClaims);assert.equal(saved.store!.items[stock.id].parent,crate.id);assert.ok(verify(saved.store!))
 const broken=structuredClone(s);broken.baseClaims![kit.id].camp!.bounds.right+=100;assert.equal(validBaseClaims(broken),false)
 Object.assign(b,peer);assert.equal(foldTent(w,'peer',tent),'');assert.deepEqual(campStatus(s,claim.camp),{tent:false,crate:true});assert.match(baseBoardAction(w,'owner',kit,'base-inspect').message!,/Лагерь неполный · Палатка отсутствует/);const degraded=restore(structuredClone(w),w.region,scene);assert.deepEqual(degraded.store!.baseClaims,s.baseClaims);assert.deepEqual(campStatus(degraded.store!,claim.camp),{tent:false,crate:true});assert.ok(verify(degraded.store!))
 // Unclaim returns the same finite physical bundle; resources never reset.
 const release=finish('owner',req(kit,'base-release'));assert.equal(release.code,'OK',release.message);assert.ok(s.items[kit.id]&&!kit.bound&&!root.object);assert.equal(s.baseClaims,undefined);assert.equal(s.items[stock.id].parent,crate.id);assert.equal(s.items[tent.id],tent);assert.equal(s.items[crate.id],crate);assert.deepEqual(w.sites,sites);assert.deepEqual(w.campaign,campaign);assert.ok(verify(s))
 console.log('ROTLINE_ACTUAL_CAMP_FOCUS '+JSON.stringify({area:campSize(claim.camp.bounds),corners:4,kit:kit.id,tent:tent.id,crate:crate.id,stock:stock.id,interrupted:denied.code,protectedGeometry:true,exactRestart:true,degradedRestart:true,releasedSame:true}))
})
