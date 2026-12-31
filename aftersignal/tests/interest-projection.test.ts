import test from 'node:test'
import assert from 'node:assert/strict'
import {interestGroups,roomInterests,selectInterest,type InterestMob,type InterestViewer} from '../network/interest.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'

const viewers:InterestViewer[]=Array.from({length:64},(_,i)=>({id:'p'+i,x:160+(i%4)*512+(i>>4),y:160+(Math.floor(i/4)%4)*512,radius:256}))
const mobs:InterestMob[]=Array.from({length:120},(_,i)=>({uid:'z'+i,x:160+(i%4)*512+(i%5)*7,y:160+(Math.floor(i/4)%4)*512+(i%7)*7,level:i%3,track:i%7?undefined:{deck:1},hp:100,cool:0,form:'ordinary',arms:[0,0],legs:[0,0],stagger:0,fallUntil:0,callAt:0,rushUntil:0,remains:'r'+i}))
const ids=(m:InterestMob[])=>m.map(z=>z.uid)
test('AOI groups conservatively include all local rays, levels/decks and grasp; dense/unknown fallback',()=>{
 const list=mobs.map(m=>({...m}))
 // Guarantee a local grasp is present even at an unusual distant position.
 list[119].grab={target:viewers[0].id}
 const original=JSON.stringify(list),groups=interestGroups(list,viewers)
 assert.ok(groups.length>0&&groups.length<=16)
 const selected=new Map(groups.flatMap(g=>g.ids.map(id=>[id,g] as const)))
 for(const v of viewers){
  const g=selected.get(v.id)
  if(!g)continue // no group is the complete, safe global fallback
  const required=list.filter(m=>Math.hypot(m.x-v.x,m.y-v.y)<=v.radius!||m.grab?.target===v.id)
  assert.ok(required.every(m=>g.mobs.includes(m)),v.id)
  // Not just ID equality: same sanitized references, exact original order.
  assert.deepEqual(g.mobs,list.filter(m=>g.mobs.includes(m)))
 }
 assert.ok(selected.get(viewers[0].id)?.mobs.includes(list[119]))
 assert.equal(JSON.stringify(list),original)
 const dense=list.map((m,i)=>({...m,x:1000+i%20,y:980+i%9}))
 const cluster=viewers.map((v,i)=>({...v,x:1005+i%8,y:982}))
 assert.equal(interestGroups(dense,cluster).length,0)
 const unknown=viewers.map(v=>({...v,radius:undefined}))
 assert.equal(interestGroups(list,unknown).length,0)
 assert.equal(interestGroups(list,viewers.map(v=>({...v,radius:513}))).length,0)
 assert.equal(interestGroups(list,[viewers[0]]).length,0)
 // Near the next cell boundary and with negative coordinates; exact radius
 // includes the boundary, and invalid positions cannot silently disappear.
 const edge:InterestViewer[]=[{id:'p0',x:-.01,y:0,radius:256},{id:'p1',x:0,y:0,radius:256}]
 const extra=[...list,{uid:'edge',x:-256.01,y:0,level:2},{uid:'bad',x:NaN,y:0}]
 for(const group of interestGroups(extra,edge))for(const id of group.ids){
  const v=edge.find(v=>v.id===id)!
  assert.ok(extra.filter(m=>!Number.isFinite(m.x)||Math.hypot(m.x-v.x,m.y-v.y)<=v.radius!).every(m=>group.mobs.includes(m)))
 }
})

test('Independent projected group deltas · exact decoded common/private data, skip/switch/fallback/resync',()=>{
 const snapshots=roomSnapshots(),interest=roomInterests()
 let refreshes=0
 const reader=snapshotReader(()=>refreshes++),legacy=snapshotReader(()=>assert.fail('legacy resync'))
 let sent:{tick:number,group?:string}|undefined,legacyTick:number|undefined
 const current=(t:number)=>({t,players:{p0:{id:'p0',x:160,y:160,online:true},p1:{id:'p1',x:672,y:672,online:true}},
  mobs:mobs.map(m=>({...m,x:m.x+t*.1,y:m.y+t*.02})),geo:{changes:{door:{open:t%2===0}}},dead:[],sites:[],campaign:{carrier:''}})
 const frame=(tick:number)=>{
  const w=current(tick),s=snapshots.capture(JSON.stringify(w).slice(0,-1),tick,true,true)!
  const groups=interestGroups(s.mobs,viewers)
  // Deliberately allow the candidate in this protocol test. Production
  // hysteresis and true byte budget are tested by the A/B benchmark.
  const projected=interest.capture(groups,tick,{removed:100000,compact:true,entry:0})
  return {w,s,groups,projected}
 }
 const parse=(prefix:string,t:number)=>JSON.parse(prefix+',"events":[{"seq":'+t+'}],"drops":[],"inputAck":'+t+'}')
 function normal(t:number,groupId='p0',skip=false,forceGlobal=false){
  const {w,s,groups,projected}=frame(t)
  const legacyPacket=parse(s.compactFor(legacyTick)??s.full,t)
  const l=legacy.read(legacyPacket)!
  assert.deepEqual(l.mobs,JSON.parse(JSON.stringify(w.mobs)));legacyTick=t
  if(skip)return
  const local=forceGlobal?undefined:projected.get(groupId)
  const selected=selectInterest(s,sent,local)
  const packet=parse(selected.prefix,t),decoded=reader.read(packet)
  assert.ok(decoded)
  assert.deepEqual(decoded.players,w.players)
  assert.deepEqual(decoded.geo,w.geo)
  assert.deepEqual(decoded.events,[{seq:t}]);assert.equal(decoded.inputAck,t)
  assert.ok(!Object.hasOwn(decoded,'interestV1')&&!Object.hasOwn(decoded,'interestMobs')&&!Object.hasOwn(decoded,'interestPatch'))
  const group=groups.find(g=>g.key===selected.group)
  const expected=group?.mobs??w.mobs
  assert.deepEqual(ids(decoded.mobs),ids(expected))
  assert.deepEqual(decoded.mobs,JSON.parse(JSON.stringify(expected)))
  if(packet.interestV1===1&&packet.snapshotPatch)
   assert.ok(packet.snapshotPatch.every((op:{path:string})=>op.path!=='/mobs'&&!op.path.startsWith('/mobs/')))
  // Presentation may mutate its copy; neither baseline may be polluted.
  if(decoded.mobs[0])decoded.mobs[0].x=-99999
  sent={tick:t,group:selected.group}
  return {packet,selected,local}
 }
 normal(1);normal(2)
 const entry=normal(3)!
 assert.equal(entry.packet.interestV1,1);assert.ok(Array.isArray(entry.packet.interestMobs))
 assert.ok(!Object.hasOwn(entry.packet,'snapshotPatch'),'global->projected requires full common')
 const d=normal(4)!
 assert.ok(Array.isArray(d.packet.interestPatch));assert.ok(Array.isArray(d.packet.snapshotPatch))
 normal(5,'p0',true)
 const skip=normal(6)!
 assert.ok(Array.isArray(skip.packet.interestMobs),'skipped group tick must receive a full local array')
 const switchGroup=normal(7,'p1')!
 assert.ok(Array.isArray(switchGroup.packet.interestMobs),'new group resets local baseline')
 const fallback=normal(8,'p1',false,true)!
 assert.equal(fallback.packet.interestV1,undefined);assert.ok(!Object.hasOwn(fallback.packet,'snapshotPatch'))
 const again=normal(9,'p0')!
 assert.equal(again.packet.interestV1,1);assert.ok(Array.isArray(again.packet.interestMobs))
 const {s,projected}=frame(10),selected=selectInterest(s,sent,projected.get('p0'))
 const corrupt=parse(selected.prefix,10)
 assert.ok(Array.isArray(corrupt.interestPatch))
 corrupt.interestBase=-1
 assert.equal(reader.read(corrupt),undefined);assert.equal(refreshes,1)
 assert.equal(reader.read(corrupt),undefined);assert.equal(refreshes,1)
 // Server SnapshotRefresh clears both sent bases. Full projected recovery.
 const {s:recovery,projected:groups}=frame(11)
 const recovered=selectInterest(recovery,undefined,groups.get('p0'))
 assert.ok(reader.read(parse(recovered.prefix,11)));assert.equal(refreshes,1)
 const {s:attack,projected:attackGroups}=frame(12)
 const malicious=parse(selectInterest(attack,{tick:11,group:recovered.group},attackGroups.get('p0')).prefix,12)
 assert.ok(Array.isArray(malicious.interestPatch))
 malicious.interestPatch=[{op:'add',path:'/__proto__/rotlineInterestPolluted',value:true}]
 assert.equal(reader.read(malicious),undefined)
 assert.equal(refreshes,2)
 assert.equal(({} as Record<string,unknown>).rotlineInterestPolluted,undefined)
})
