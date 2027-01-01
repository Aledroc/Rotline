import test from 'node:test'
import assert from 'node:assert/strict'
import {columnPrefix,columnSnapshotReader,columnSnapshots} from '../network/column-snapshots.ts'
import {nearFarColumns,nearFarRequested,nearFarTemporalColumns} from '../network/near-far-columns.ts'
import {nearFarViewport,nearFarViewRadius,readNearFarView} from '../network/near-far-viewport.ts'
const norm=<T>(v:T):T=>JSON.parse(JSON.stringify(v))
const wire=(prefix:string,local:object={})=>JSON.parse(prefix+','+JSON.stringify(local).slice(1))
function actor(x:number,y:number,t:number){return {x,y,hp:100,online:true,water:80-t/80,food:90-t/40,motion:{yaw:t/8,pace:t/20,distance:t/100,step:t/8,crouch:0},vital:{life:1,wet:t/99},level:0}}
function world(t:number){
 const roadVehicles=[{id:'farcar',x:800-t*.1,y:800,yaw:t*.1,speed:t/20,fuelMl:7000-t,condition:100,revision:0,driver:'driver',passenger:'passenger'},
 {id:'nearcar',x:20+t*.1,y:20,yaw:t*.1,speed:t/20,fuelMl:9000-t,condition:100,revision:0,driver:'other',passenger:''}]
 return {t,geo:{blocked:[],id:'map'},sites:[{open:true}],driver:'',players:{own:actor(t*.1,0,t),near:actor(200+t*.1,20,t),other:actor(20+t*.1,20,t),selected:actor(800+t*.1,900,t),driver:actor(800-t*.1,800,t),passenger:actor(800-t*.1,800,t)},mobs:Array.from({length:120},(_,i)=>({uid:'z'+i,x:(i<8?100:800)+i+t*.1,y:i<8?0:800,hp:100,cool:t/3})),roadVehicles,static:'x'.repeat(8000)}
}
const viewer={id:'own',x:0,y:0,radius:256,selected:'selected'}
test('the only sampled values are named continuous pose columns; near, selected, passenger, critical and all other data exact',()=>{
 const planner=nearFarColumns(),columns=columnSnapshots(),read=columnSnapshotReader(),geometry={},old=new Map<number,any>()
 let last:number|undefined,version=0,stale=0,fulls=0
 assert.deepEqual(nearFarTemporalColumns,[0,1,12,13,14,15,22,23,28,29,30,31])
 for(let t=10;t<=35;t++){
  const source=world(t)
  if(t===14)source.mobs[20].hp=50
  if(t===15)source.players.driver.level=1
  if(t>=16)source.players.driver.level=1
  if(t>=23){source.roadVehicles[0].x=310-t*.1;source.players.driver.x=310-t*.1;source.players.passenger.x=310-t*.1;source.roadVehicles[0].y=0;source.players.driver.y=0;source.players.passenger.y=0}
  const before=norm(source),p=columnPrefix(source)!,common=columns.capture(p,t)!,g=planner.capture(source,p,t,[viewer],geometry,t>=30?1:0),f=g.frames.get('own')!
  assert(f&&g.stats.historyValues<=512000)
  let prefix=version===f.version?f.prefixFor(last,common.common):undefined
  if(!prefix){prefix=f.full(common.common);fulls++}
  version=f.version;last=t
  const ack={epoch:1,radius:256,mode:'group'}
  const packet=wire(prefix,{nearFarAck:ack,events:[{seq:t}],drops:[{id:'private'}]}),input=norm(packet)
  const got=read.read(packet)!;assert(got,'actual native column reader accepts group stream')
  assert.deepEqual(packet,input);assert.deepEqual(source,before);assert.deepEqual(got.events,[{seq:t}]);assert.deepEqual(got.drops,[{id:'private'}])
  if(!packet.snapshotPatch)assert.deepEqual(got.nearFarAck,ack)
  assert.deepEqual(got.players.own,source.players.own);assert.deepEqual(got.players.near,source.players.near);assert.deepEqual(got.players.selected,source.players.selected)
  assert.deepEqual(got.roadVehicles[1],source.roadVehicles[1]);assert.deepEqual(got.players.other,source.players.other)
  const dec=columnPrefix(got)!;for(let i=0;i<p.columns.length;i++)if(!nearFarTemporalColumns.includes(i as never))assert.deepEqual(dec.columns[i],p.columns[i],'nonpresentation column '+i)
  const expected=norm(source) as any
  // Check all ordinary fields, including per-row optional presence and private
  // suffix, independently of the continuous sampled values.
  const strip=(v:any)=>{for(const r of Object.values(v.players) as any[]){delete r.x;delete r.y;for(const k of ['yaw','pace','distance','step'])delete r.motion[k]}for(const r of v.mobs){delete r.x;delete r.y}for(const r of v.roadVehicles)for(const k of ['x','y','yaw','speed'])delete r[k];delete v.nearFarAck;delete v.events;delete v.drops;return v}
  assert.deepEqual(strip(norm(got)),strip(expected))
  for(let i=8;i<120;i++){const lag=(source.mobs[i].x-got.mobs[i].x)/.1;assert(lag>=-1e-6&&lag<10+1e-6);if(lag>.5)stale++}
  if(t===14)assert.deepEqual(got.mobs[20],source.mobs[20])
  if(t===15||t>=23)assert.deepEqual(got.players.driver,source.players.driver)
  if(t>=23){assert.deepEqual(got.players.passenger,source.players.passenger);assert.deepEqual(got.roadVehicles[0],source.roadVehicles[0])}
  old.set(t,norm(got))
 }
 assert(stale>100&&fulls>=2)
})
test('identity/reorder, unknown radius, cohort membership, bounded history and missing base fall back exactly',()=>{
 const f=nearFarColumns(),columns=columnSnapshots(),g={},w=world(10),p=columnPrefix(w)!
 const first=f.capture(w,p,10,[viewer],g,0),v=first.frames.get('own')!;assert(v)
 assert.equal(v.prefixFor(999,columns.capture(p,10)!.common),undefined)
 const x=world(11),a=f.capture(x,columnPrefix(x)!,11,[viewer,{id:'near',x:0,y:0,radius:256}],g,0);assert.notEqual(a.frames.get('own')?.version,v.version)
 x.mobs.reverse();const b=f.capture(x,columnPrefix(x)!,12,[viewer],g,0);assert.notEqual(b.frames.get('own')?.version,a.frames.get('own')?.version)
 const c=f.capture(x,columnPrefix(x)!,13,[{...viewer,radius:1024}],g,0);assert.equal(c.frames.size,0)
 const viewers=Array.from({length:17},(_,i)=>({id:'v'+i,x:128*i,y:0,radius:256}));assert.equal(f.capture(x,columnPrefix(x)!,14,viewers,g,0).frames.size,0)
 const noid=norm(x);delete (noid.mobs[1] as any).uid;assert.equal(f.capture(noid,columnPrefix(noid)!,15,[viewer],g,0).frames.size,0)
 assert(nearFarRequested(new URLSearchParams('snapshot=1&control=2&columns=1&nearfar=1'),true))
 for(const q of ['','&pose=1','&flow=1','&aoi=1'])assert.equal(nearFarRequested(new URLSearchParams('snapshot=1&control=2&columns=1'+q),true),false)
})
test('viewport expansion only after matching decoded full; unsupported once, invalid controls fail exact',()=>{
 const v=nearFarViewport(256);assert.equal(v.supported,undefined)
 assert.equal(v.observe(false,undefined),false);assert.equal(v.supported,undefined)
 v.observe(true,{epoch:0,radius:2048,mode:'exact'});assert.equal(v.supported,true)
 assert(v.expand(320));assert(v.waiting);assert.equal(v.epoch,2)
 for(const [full,ack] of [[false,{epoch:2,radius:320,mode:'exact'}],[true,undefined],[true,{epoch:1,radius:512,mode:'exact'}],[true,{epoch:2,radius:256,mode:'exact'}]] as const){assert(!v.observe(full,ack));assert(v.waiting)}
 assert(v.observe(true,{epoch:2,radius:320,mode:'exact'}));assert(!v.waiting)
 v.reset(256);v.observe(true,undefined);assert.equal(v.supported,false);assert(v.expand(400));assert(!v.waiting)
 assert(nearFarViewRadius(1280,720,1280,720)===256);assert(nearFarViewRadius(2560,1600)>256);assert.equal(nearFarViewRadius(NaN,100),2048)
 const initial={epoch:0,radius:2048,valid:false},one=readNearFarView(initial,1,256);assert.deepEqual(one,{epoch:1,radius:256,valid:true});assert.equal(readNearFarView(one,1,256),one)
 for(const args of [[0,256],[1,300],[2,255],['2',300],[2,9000]] as const)assert.equal(readNearFarView(one,args[0],args[1]).valid,false)
 assert.deepEqual(readNearFarView(one,2,320),{epoch:2,radius:320,valid:true})
})
