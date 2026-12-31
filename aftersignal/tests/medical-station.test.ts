import {test} from 'node:test'
import assert from 'node:assert/strict'
import {medicalFixture} from './medical-station-fixture.ts'
import {available,startAid,advanceAid,incomingAid} from '../survival/aid.ts'
import {move,verify} from '../inventory/ledger.ts'
import {medicalStation} from '../survival/medical-station.ts'
import {duration} from '../characters/work.ts'
import {change} from '../worldgen/scene.ts'
test('actual tagged ordinary clinic: opened shared equipment, consent, finite item, no extra HP',()=>{
 const {world:w,root,dressing,helper,patient,fixture}=medicalFixture(['helper','patient']),s=w.store!,p=w.players[helper],q=w.players[patient]
 assert.equal(available(w,helper,patient,3).filter(x=>x.source==='station'&&!x.reason).length,0)
 assert.match(available(w,helper,patient,3).find(x=>x.source==='station')!.reason!,/Откройте/)
 root.opened=true;root.open=true
 assert.equal(move(s,dressing,root,1).code,'')
 const selection=()=>available(w,helper,patient,3).find(x=>x.source==='station'&&x.item===dressing.id)!
 assert.equal(selection().ms,Math.round(duration(p,dressing)*.85))
 const first=selection();assert.ok(startAid(w,helper,patient,3,first.key))
 const decline=incomingAid(w,patient)[0]
 assert.ok(startAid(w,patient,patient,3,decline.key))
 assert.ok(s.items[dressing.id]&&q.body[3].loss)
 assert.ok(startAid(w,helper,patient,3,selection().key))
 // A closed/looted fixture must invalidate the pending job without charge.
 root.open=false;w.t=p.vital.job!.until;advanceAid(w,helper,false)
 assert.ok(s.items[dressing.id]&&q.body[3].loss)
 root.open=true;const before=q.hp
 assert.ok(startAid(w,helper,patient,3,selection().key));w.t=p.vital.job!.until;advanceAid(w,helper,false)
 assert.equal(s.items[dressing.id],undefined);assert.equal(q.body[3].loss,0);assert.equal(q.body[3].bandaged,true);assert.equal(q.hp,before)
 assert.ok(verify(s));assert.ok(!selection())
 assert.equal(JSON.parse(JSON.stringify(w)).store.items[dressing.id],undefined)
 change(w,fixture.id,{broken:true});assert.equal(medicalStation(w,p,q)?.stock.length,0)
 console.log('Distinct mapped clinic, actual shared trolley item: refusal and closure consume nothing; one finite item used at completion, bandage persisted without bonus HP.')
})
