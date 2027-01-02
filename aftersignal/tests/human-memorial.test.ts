import assert from 'node:assert/strict'
import test from 'node:test'
import {humanMemorialFixture} from './human-memorial-fixture.ts'
import {healthView,available,startAid,advanceAid} from '../survival/aid.ts'
import {attach,releaseDrag,readDiary} from '../survival/lifecycle.ts'
import {commonState,worldFrame} from '../inventory/public.ts'
import {wear,refresh} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {memorialsNear,memorialMorale,memorialChalkWear} from '../survival/memorial.ts'
import {restore} from '../persistence.ts'
import {change} from '../worldgen/scene.ts'
import {visible} from '../sim.ts'
import {distance} from '../worldgen/spatial.ts'

const choice=(w:ReturnType<typeof humanMemorialFixture>['w'],id:string)=>available(w,id,id,healthView(w,id).zone).find(v=>v.op==='memorial')
function start(w:ReturnType<typeof humanMemorialFixture>['w'],id:string){const c=choice(w,id);assert.ok(c&&!c.reason);assert.ok(startAid(w,id,id,healthView(w,id).zone,c.key));return w.players[id].vital.job!}
function finish(w:ReturnType<typeof humanMemorialFixture>['w'],id:string){w.t=w.players[id].vital.job!.until;advanceAid(w,id,false)}

test('Actual former hero death record: voluntary single physical chalk mark, stale and concurrent denied, body/diary unchanged, private ground visibility, restore',()=>{
 const f=humanMemorialFixture(['owner','peer','dead']),{w,scene,body,root,record,aChalk,bChalk,contents,outside,door}=f,s=w.store!,a=w.players.owner,b=w.players.peer
 const before=[a.morale!,b.morale!],oldDiary=structuredClone(s.items[record.diary]);assert.equal(memorialsNear(w,'owner'),undefined);assert.equal(healthView(w,'owner').journal[0].markAt,undefined)
 const old=restore(structuredClone(w),w.region,scene);assert.equal(old.settlement.records[0].marked,undefined);assert.ok(verify(old.store!))
 // Actual cancellation via movement and exact physical source revision.
 start(w,'owner');advanceAid(w,'owner',true);assert.equal(aChalk.durability,100);assert.equal(record.marked,undefined);assert.equal(a.morale,before[0])
 start(w,'owner');wear(s,aChalk,10);finish(w,'owner');assert.equal(aChalk.durability,90);assert.equal(record.marked,undefined);assert.equal(a.morale,before[0]);refresh(w,'owner')
 // Moving the actual body invalidates the signed action even with the same root.
 start(w,'owner');attach(w,body,outside);finish(w,'owner');assert.equal(record.marked,undefined);assert.equal(aChalk.durability,90);attach(w,body,f.bodyAt)
 // Current valid competing jobs. First completion alone wears its chalk and awards +4.
 const one=start(w,'owner'),two=start(w,'peer');assert.equal(one.until,two.until);finish(w,'owner');finish(w,'peer')
 const mark=w.settlement.records[0].marked!;assert.ok(mark);assert.equal(mark.by,a.profile.call);assert.equal(mark.at,w.t);assert.equal(aChalk.durability,90-memorialChalkWear);assert.equal(bChalk.durability,100);assert.equal(a.morale,before[0]+memorialMorale);assert.equal(b.morale,before[1]);assert.equal(w.settlement.records.length,1);assert.deepEqual(root.contents,contents);assert.deepEqual(s.items[record.diary],oldDiary);assert.equal(record.read,undefined)
 assert.match(choice(w,'peer')!.reason!,/уже оставлена/);assert.equal(startAid(w,'peer','peer',healthView(w,'peer').zone,choice(w,'peer')!.key),false)
 assert.deepEqual(memorialsNear(w,'owner'),[mark.where]);assert.deepEqual(JSON.parse(worldFrame(w,'peer')).insights.memorials,[mark.where]);assert.equal(JSON.stringify(commonState(w)).includes('memorials'),false);assert.equal(JSON.stringify(commonState(w)).includes('"marked"'),false);assert.equal('where' in healthView(w,'owner').journal[0],false)
 // Existing actual open/closed wall and level checks, not a global new marker.
 Object.assign(b,outside);assert.ok(visible(w,b,mark.where,false));change(w,door.id,{open:false});assert.equal(visible(w,b,mark.where,false),false);assert.equal(memorialsNear(w,'peer'),undefined);change(w,door.id,{open:true});b.level=1;assert.equal(memorialsNear(w,'peer'),undefined);Object.assign(b,f.bAt)
 // Original corpse handling and diary independent of the fixed mark.
 const h=healthView(w,'peer'),drag=h.actions.find(v=>v.op==='drag'&&!v.reason);assert.ok(drag&&startAid(w,'peer','peer',h.zone,drag.key));finish(w,'peer');assert.equal(b.vital.drag,root.id);Object.assign(b,outside);attach(w,body,b);releaseDrag(w,b);assert.ok(distance(body,f.bodyAt)>1);assert.deepEqual(root.contents,contents);assert.deepEqual(memorialsNear(w,'owner'),[mark.where]);assert.match(readDiary(w,'peer',record.diary)!,/\+20%/);assert.equal(readDiary(w,'peer',record.diary),'Дневник уже изучен');assert.deepEqual(record.marked,mark)
 const restored=restore(structuredClone(w),w.region,scene);restored.players.owner.online=true;assert.deepEqual(restored.settlement.records[0].marked,mark);assert.deepEqual(memorialsNear(restored,'owner'),[mark.where]);assert.equal(restored.store!.items[aChalk.id].durability,80);assert.ok(verify(restored.store!))
 const invalid=structuredClone(w);invalid.settlement.records[0].marked!.where.x=1e308;assert.throws(()=>restore(invalid,w.region,scene),/памятная отметка/)
 // No mark eligibility for a nonhero corpse or current carrier/turned record.
 const saved=record.marked;delete record.marked;Object.assign(b,f.bAt);attach(w,body,f.bodyAt);body.carrier='owner';assert.equal(choice(w,'peer'),undefined);delete body.carrier;record.turn=true;assert.equal(choice(w,'peer'),undefined);record.turn=false;const key=body.record;delete body.record;assert.equal(choice(w,'peer'),undefined);body.record=key;record.marked=saved;assert.ok(verify(s))
 console.log('ROTLINE_HUMAN_MEMORIAL_FOCUS '+JSON.stringify({root:root.id,record:record.key,diary:record.diary,worldMark:mark,wear:memorialChalkWear,morale:memorialMorale,repeatDenied:true,concurrent:true,staleSource:true,staleBody:true,closedDoor:true,otherFloor:true,oldSave:true,diaryIndependent:true,restart:true}))
})
