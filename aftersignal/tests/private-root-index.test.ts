import test from 'node:test'
import assert from 'node:assert/strict'
import {naturalFleet} from './road-density-fixture.ts'
import {makeFleetStress} from './fleet-stress-fixture.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize} from '../interiors/supplies.ts'
import {initialize} from '../inventory/state.ts'
import {grant,refresh,ground} from '../inventory/actors.ts'
import {addRoot,issue,verify} from '../inventory/ledger.ts'
import {view,inventoryViewPass} from '../inventory/access.ts'
import type {World} from '../sim.ts'
const ids=Array.from({length:64},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
const percent=(xs:number[],q:number)=>xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*q)-1]
function exact(w:World,actors:readonly string[]){
 const before=JSON.stringify(w.store),read=inventoryViewPass(w)
 for(const id of actors)assert.equal(JSON.stringify({inventory:read(id)}),JSON.stringify({inventory:view(w,id)}),'complete original authorized bytes '+id)
 assert.equal(JSON.stringify(w.store),before,'all native reads in the synchronous pass are physically nonmutating')
}
test('Q0.2 per-network-pass ordered roots: actual native ledger bytes and material 52-screen benchmark',()=>{
 const {world:w,footIds}=makeFleetStress(naturalFleet(),ids,true)
 for(const p of Object.values(w.players))p.online=true
 assert.equal(footIds.length,52);assert.equal(w.mobs.length,120);assert.equal(w.roadVehicles?.length,11)
 exact(w,ids)
 const full=ids.map(id=>view(w,id))
 assert(full.some(v=>v.workshop||v.roadWindow||v.roadWheel||v.roadService||v.roadHeadlight||v.vanWheel),'actual vehicle-adjacent private service context in native full packet')
 const native=()=>{let bytes=0;for(const id of footIds)bytes+=JSON.stringify({inventory:view(w,id)}).length;return bytes}
 const indexed=()=>{const read=inventoryViewPass(w);let bytes=0;for(const id of footIds)bytes+=JSON.stringify({inventory:read(id)}).length;return bytes}
 const expected=native();assert.equal(indexed(),expected)
 for(let i=0;i<6;i++){native();indexed()}
 const a:number[]=[],b:number[]=[]
 for(let i=0;i<32;i++){
  const order=i%2?[indexed,native]:[native,indexed]
  for(const f of order){const start=performance.now(),bytes=f(),elapsed=performance.now()-start;assert.equal(bytes,expected);(f===native?a:b).push(elapsed)}
 }
 const a95=percent(a,.95),b95=percent(b,.95),a50=percent(a,.5),b50=percent(b,.5)
 const result={players:ids.length,footScreens:footIds.length,actualRoots:Object.keys(w.store!.roots).length,actualItems:Object.keys(w.store!.items).length,bytesPerBatch:expected,samples:a.length,nativeP95:a95,indexedP95:b95,nativeP50:a50,indexedP50:b50,gainPct:100*(1-b95/a95),savedMs:a95-b95}
 // Exact shared old/new view proof under real membership changes in an
 // additional native training hospital fixture; no authority or fixture
 // geometry is modified in the representative timing above.
 const scene=buildScene('training'),clinic=district('training',scene),aId=ids[0],bId=ids[1],cId=ids[2]
 clinic.mobs=[]
 const floor=floorOf(scene,scene.plans.get(clinic.sites[4].plan!)!)!,cart=floor.fixtures.find(v=>v.kind==='trolley')!
 for(const [i,id] of [aId,bId,cId].entries()){const p=clinic.players[id]=spawnHero(clinic,'medic',i);p.online=true;if(i<2)Object.assign(p,cart.stand)}
 const s=initialize(clinic);s.seed='actual-shared-root-index'
 const [shared,closed]=materialize(clinic,floor,cart);shared.open=shared.opened=true
 if(!shared.contents.length)issue(s,shared,'med_01')
 const secret=issue(s,closed,'signal_02'),remote=grant(clinic,cId,'camp_06')
 const onGround=ground(s,cart.stand);issue(s,onGround,'med_01')
 const first=view(clinic,aId),second=view(clinic,bId)
 assert(first.roots.some(r=>r.id===shared.id)&&second.roots.some(r=>r.id===shared.id))
 assert(first.roots.some(r=>r.id===onGround.id)&&second.roots.some(r=>r.id===onGround.id))
 assert(!first.items.some(v=>v.id===secret.id||v.id===remote.id))
 exact(clinic,[aId,bId,cId])
 const reader=inventoryViewPass(clinic);reader(aId);reader(bId)
 const gained=grant(clinic,aId,'camp_06');refresh(clinic,aId)
 assert.equal(JSON.stringify(reader(aId)),JSON.stringify(view(clinic,aId)),'same-tick real owner mutation changes rev and discards pass')
 assert(reader(aId).items.some(v=>v.id===gained.id))
 clinic.t++
 const added=addRoot(s,'p/'+bId+'/new-physical-pocket','pocket','Новая ёмкость',{owner:bId})
 assert(reader(bId).roots.some(r=>r.id===added.id),'next tick always rebuilds even root membership changed without rev')
 assert.equal(JSON.stringify(reader(aId)),JSON.stringify(view(clinic,aId)))
 // One open view and ordinary command projection still use the old path;
 // no state from shared or remote contents becomes exposed by the index.
 assert(verify(s))
 console.log('ROTLINE_PRIVATE_ROOT_INDEX '+JSON.stringify(result))
 assert(a95-b95>.5&&b95<a95*.85&&b50<=a50*1.05,'actual complete private-view p95 must improve >15% and >0.5ms without median regression')
})
