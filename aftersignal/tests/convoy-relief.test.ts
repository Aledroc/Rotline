import assert from 'node:assert/strict'
import test from 'node:test'
import {convoyReliefFixture} from './convoy-relief-fixture.ts'
import {district,clear,visible,move as walk} from '../sim.ts'
import {convoyReceipt,convoyRead,convoyReward,deliverConvoy,prepareConvoy,validateConvoy} from '../community/convoy.ts'
import {market,caravan,quote} from '../inventory/market.ts'
import {beginInventory,advanceInventory,byCommand,ref} from '../inventory/commands.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {ground,personal,refresh} from '../inventory/actors.ts'
import {issue,move,verify,used,mass,consume} from '../inventory/ledger.ts'
import {worldFrame,commonFrame,commonState} from '../inventory/public.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import {restore} from '../persistence.ts'
import {tickHour} from '../inventory/catalog.ts'
import {distance} from '../worldgen/spatial.ts'
import {metres} from '../worldgen/route.ts'
import {removedWheel,wheelHardware} from '../worldgen/wheel-hardware-state.ts'
import type {Request} from '../inventory/model.ts'
import {reachables} from '../inventory/access.ts'
import {prepareBasket} from '../inventory/market-basket.ts'

test('Actual fresh convoy V17 G4: physical six original boxes, native missing M wheel, real manual delivery and capped later market transfer, legacy unchanged',()=>{
 const f=convoyReliefFixture(['owner','peer']),{world:w,scene,v,c,root,rear,route}=f,s=w.store!,a=w.players.owner,b=w.players.peer,receipt=s.roots[convoyReceipt],counter=s.roots[market],baseline=s.market!.relation
 validateConvoy(w);const actualIds=Object.keys(s.items).sort(),ordinaryCargo=root.contents.filter(id=>!c.rows.some(r=>r.crate===id));assert.equal(c.rows.length,6);assert.equal(receipt.contents.length,0);prepareConvoy(w);assert.deepEqual(Object.keys(s.items).sort(),actualIds);assert.ok(removedWheel(s,v.id));assert.equal(v.driver,'');assert.equal(s.roadWheels![v.id].mounted[removedWheel(s,v.id)!],'');assert.ok(s.items[wheelHardware(s,v.id)!.removed!.jack]);assert.ok(convoyRead(w,'peer')?.driver)
 assert.equal(JSON.stringify(commonState(w)).includes('"convoy"'),false);assert.equal(JSON.stringify(worldFrame(w,'peer')).includes(c.rows[0].crate),false,'no private manifest IDs in nearby driver frame')
 // Actual same rules path optional save absent: existing bare mapped
 // world restoration does not generate a convoy or any extra receipt.
 const old=district(w.region,scene);assert.equal(old.campaign.convoy,undefined);const oldCount=Object.keys(old.store!.items).length;const oldRestored=restore(structuredClone(old),old.region,scene);assert.equal(oldRestored.campaign.convoy,undefined);assert.equal(oldRestored.store!.roots[convoyReceipt],undefined);assert.equal(Object.keys(oldRestored.store!.items).length,oldCount)
 let n=0
 function inventory(id:string,c:Omit<Request,'v'|'commandId'|'inputSeq'>){const p=w.players[id],commandId='convoy-'+(++n),r=beginInventory(w,id,{...c,v:1,commandId,inputSeq:n} as Request);if(!p.packing)return r?.code;w.t=p.packing.until;advanceInventory(w,id,false);return byCommand(s,id,commandId)?.code}
 assert.equal(inventory('owner',{type:'Search',from:ref(root),option:'0'}),'OK');assert.ok(v.cargoOpen&&root.open)
 const hands=personal(s,'owner','hands')
 function take(i:number){const row=c.rows[i],box=s.items[row.crate];assert.equal(inventory('owner',{type:'MoveItem',from:ref(root),to:ref(hands),itemId:box.id,itemRev:box.rev,count:1}),'OK');assert.equal(box.parent,hands.id);assert.equal(s.items[row.payload].parent,box.id);assert.equal(s.items[row.payload].rev,row.payloadRev)}
 function path(points:typeof route){for(const end of points.slice(1)){let stalled=0;for(let j=0;distance(a,end)>.025;j++){
  assert.ok(j<10000,'actual native movement segment stuck')
  const d=distance(a,end),before=distance(a,end);walk(w,a,{x:end.x-a.x,y:end.y-a.y},Math.min(3.6,d*20));const after=distance(a,end);if(before-after<.001)stalled++;else stalled=0;assert.ok(stalled<12,'actual shared movement blocked at '+JSON.stringify({x:a.x,y:a.y,end}));assert.ok(after<before+.001,'actual walk never teleports or increases distance')
 }}}
 function choice(){return roomOptions(w,'owner').find(o=>o.op==='convoy-deliver')!}
 function complete(){const opt=choice();assert.ok(opt&&!opt.reason,opt?.reason);assert.ok(useRoom(w,'owner',exactIntentOf(opt)));assert.ok(a.job);w.t=a.job.until;assert.ok(workRoom(w,'owner',false));assert.equal(a.job,undefined)}
 take(0);path(route);assert.ok(distance(a,c.receiver)<.08);assert.equal(convoyRead(w,'owner')?.offer?.reason,undefined);assert.equal(JSON.stringify(worldFrame(w,'owner')).includes(c.rows[0].payload),false,'private offer uses crate/root revisions, not payload IDs')
 const stale=choice();assert.ok(useRoom(w,'owner',exactIntentOf(stale)));assert.ok(a.job);assert.ok(workRoom(w,'owner',true));assert.equal(s.market!.relation,baseline);assert.equal(c.rows[0].delivered,undefined);assert.equal(s.items[c.rows[0].crate].parent,hands.id)
 // Same original payload ID/count but changed revision is not original intact
 // manifest (e.g. split/consume/recombine). Isolated clone never mutates live.
 const altered=restore(structuredClone(w),w.region,scene);altered.players.owner.online=true;const x=altered.store!.items[c.rows[0].payload],box=altered.store!.items[c.rows[0].crate];assert.ok(consume(altered.store!,x,1));const replacement=issue(altered.store!,box,x.definitionId,1,altered.t);assert.ok(replacement.id!==x.id);const denied=convoyRead(altered,'owner')!.offer!;assert.match(denied.reason!,/неполная/);assert.match(deliverConvoy(altered,'owner',denied.subject),/неполная/);assert.equal(altered.store!.market!.relation,baseline)
 const counterBefore=ref(counter),quoted=s.items[counter.contents[0]],oldQuote=quote(s,quoted,1).value
 complete();assert.equal(s.market!.relation,baseline+2);assert.ok(counter.rev>counterBefore.rev);const site=w.sites[2],stand=[site,...[.35,.7,1.05].flatMap(d=>Array.from({length:8},(_,i)=>({x:site.x+d*Math.cos(i*Math.PI/4),y:site.y+d*Math.sin(i*Math.PI/4),level:0})))].find(q=>clear(w,q)&&visible(w,q,site,false)&&distance(q,site)<=1.4);assert.ok(stand);Object.assign(b,{x:stand.x,y:stand.y,level:0});const staleBasket:Request={v:1,type:'TradeBasket',commandId:'old-market-quote',inputSeq:900,from:counterBefore,option:String(oldQuote),basket:[{from:counterBefore,itemId:quoted.id,itemRev:quoted.rev,count:1}]};assert.equal(prepareBasket(w,'peer',staleBasket,reachables(w,'peer').allowed).code,'STALE_CONTAINER');Object.assign(b,f.bAt);assert.ok(c.rows[0].delivered!==undefined);assert.equal(s.items[c.rows[0].crate].parent,convoyReceipt);assert.equal(c.rows[0].released,undefined);assert.match(deliverConvoy(w,'owner',stale.subject),/Нужна|изменились/)
 // Native compact private local key: receiver offer disappears on leaving;
 // no hidden current driver/manifest location in shared state.
 const snapshots=roomSnapshots(),read=snapshotReader(),first=snapshots.capture(commonFrame(w),w.t,true)!;assert.ok(read.read(JSON.parse(worldFrame(w,'owner',first.full)))?.convoy?.offer)
 path(route.slice().reverse());w.t++;assert.ok(distance(a,rear)<.08);const next=snapshots.capture(commonFrame(w),w.t,true)!;assert.ok(next.compact);const current=read.read(JSON.parse(worldFrame(w,'owner',next.compact)));assert.ok(current&&!current.convoy?.offer)
 // Remaining five exact independent physical boxes: real native pickup,
 // same shared movement route and existing timed action; no new item stock.
 for(let i=1;i<6;i++){
  take(i);path(route);complete();assert.equal(s.items[c.rows[i].crate].parent,convoyReceipt);assert.equal(s.market!.relation,baseline+convoyReward(i+1));if(i<5)path(route.slice().reverse())
 }
 assert.deepEqual(root.contents,ordinaryCargo);assert.equal(receipt.contents.length,6);assert.equal(s.market!.relation,baseline+9);assert.equal(choice().reason,'Вся партия уже принята');assert.ok(c.rows.every(r=>r.delivered!==undefined&&r.released===undefined));assert.ok(verify(s))
 // Same seed/day/initial normal market below cap. Baseline suppresses only
 // the story release in this isolated clone, not the existing daily issuance.
 const capWorld=structuredClone(w),baselineWorld=structuredClone(w);delete baselineWorld.campaign.convoy
 const nextDay=Math.floor(w.t/(tickHour*24))+1;w.t=baselineWorld.t=nextDay*tickHour*24;caravan(baselineWorld);caravan(w)
 const ordinary=baselineWorld.store!.roots[market].contents.slice();assert.equal(ordinary.length+6,counter.contents.length);assert.deepEqual(counter.contents.slice(0,ordinary.length),ordinary)
 for(const id of ordinary)assert.deepEqual(s.items[id],baselineWorld.store!.items[id],'same actual normal daily lot and quantity')
 assert.ok(c.rows.every(r=>r.released===w.t&&s.items[r.payload].parent===market&&s.items[r.crate].contents.length===0));const actualMarket=counter.contents.slice(),units=Object.keys(s.items).length;caravan(w);assert.deepEqual(counter.contents,actualMarket);assert.equal(Object.keys(s.items).length,units);assert.equal(s.market!.relation,baseline+9);assert.ok(verify(s))
 // Actual full later day defers all intact accepted stock, then moves same
 // six IDs on a later arrival with genuine physically freed market slots.
 const cs=capWorld.store!,cc=capWorld.campaign.convoy!,cb=cs.roots[market];while(cb.contents.length<60)issue(cs,cb,'pantry_07',1,capWorld.t)
 capWorld.t=nextDay*tickHour*24;caravan(capWorld);assert.equal(cb.contents.length,60);assert.ok(cc.rows.every(r=>r.released===undefined&&cs.items[r.payload].parent===r.crate))
 const reserved=ground(cs,cc.receiver,'Тестовый выкупленный запас');for(const id of cb.contents.slice(0,20))assert.equal(move(cs,cs.items[id],reserved).code,'');capWorld.t+=tickHour*24;caravan(capWorld);assert.ok(cc.rows.every(r=>r.released===capWorld.t&&cs.items[r.payload].parent===market&&cs.items[r.crate].contents.length===0));assert.equal(cs.market!.relation,baseline+9);assert.ok(verify(cs))
 const loaded=restore(structuredClone(w),w.region,scene);assert.deepEqual(loaded.campaign.convoy,c);assert.equal(loaded.store!.market!.relation,baseline+9);assert.deepEqual(loaded.store!.roots[market].contents,actualMarket);assert.ok(verify(loaded.store!))
 const invalid=structuredClone(w);invalid.campaign.convoy!.rows[1].crate=invalid.campaign.convoy!.rows[0].crate;assert.throws(()=>restore(invalid,w.region,scene),/партии G4/)
 console.log('ROTLINE_CONVOY_FOCUS '+JSON.stringify({region:w.region,vehicle:v.id,routeMetres:metres(route),cargoLitres:root.capacityMl/1000,ordinaryLots:ordinaryCargo.length,crateIds:c.rows.map(r=>r.crate),payloadIds:c.rows.map(r=>r.payload),trust:9,fullCapDeferred:60,normalLots:ordinary.length,marketAfter:counter.contents.length,staleBasket:true,exactPayloadRevisions:true,oldSave:true,stale:true,cancel:true,compactPrivate:true,durable:true}))
})
