import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {buildPerimeters} from '../worldgen/doors.ts'
import {attachFunctions} from '../worldgen/roles.ts'
import {resolveSolids,overlap} from '../worldgen/solids.ts'
import {createScene,planAt,traversable} from '../worldgen/scene.ts'
import {worldBounds,stream} from '../worldgen/spatial.ts'
import {fillParcels} from '../worldgen/terrain.ts'
import {occupiesRoad} from '../worldgen/roads.ts'
import {inShape} from '../worldgen/shape.ts'
import {inflatePlan,packPlan} from '../worldgen/plan-codec.ts'

const count=Number(process.argv[2]||1000)
assert.ok(Number.isInteger(count)&&count>0)
const kinds=['laundry','hospital','police','garage','house','detached','apartments','terrace','supermarket',
 'convenience','pharmacy','clinic','fire_station','car_repair','fuel','warehouse','industrial','school','library',
 'hotel','restaurant','office','station','farm','barn','place_of_worship','sports_centre','hardware','post_office','unknown']
const counts=Object.fromEntries(kinds.map(kind=>[kind,{attempted:0,approved:0,retried:0,voids:0,rejected:0,courts:0}]))
const faults=[]
const samples=Array.from({length:count},(_,i)=>i)
for(const n of samples){
 const seed='inspection-'+n
 const roads=[],parcels=[]
 for(const [i,kind] of kinds.entries()){
  const id='game/'+kind+'/'+n
  const rand=stream(seed,'parcel',id)
  const angle=(rand()-.5)*Math.PI
  const x=175+i%6*310,y=170+Math.floor(i/6)*330
  const width=10+rand()*27,depth=8+rand()*17
  parcels.push({id,kind,centre:{x,y},direction:{x:Math.cos(angle),y:Math.sin(angle)},width,depth})
  const roadY=y-(13+rand()*15)
  roads.push({a:{x:x-50,y:roadY,node:id+'a'},b:{x:x+50,y:roadY,node:id+'b'},id:id+'-street',way:id+'-street',
   vehicle:true,foot:true,level:0,width:6,bridge:false,tunnel:false,link:false,oneway:0,kind:'residential',surface:'asphalt',clearance:99})
  counts[kind].attempted++
 }
 const layer={features:[],roads,masks:[],pois:[],entrances:[],diagnostics:[]}
 const log=[]
 layer.features=fillParcels(layer,parcels,seed,log)
 // A failed parcel stays empty. Try a separate, unobstructed lot for a compulsory function.
 const unused=parcels.filter(v=>!layer.features.some(f=>f.id===v.id))
 if(unused.length){
  for(const {kind} of unused)counts[kind].voids++
  const fallback=unused.map(p=>({...p,centre:{...p.centre,y:p.centre.y+68}}))
  layer.features.push(...fillParcels(layer,fallback,seed,log))
 }
 const {solids,diagnostics}=resolveSolids(layer.features)
 const roles=attachFunctions(solids,layer)
 const plans=buildPerimeters(solids,layer,roles,seed).map(p=>inflatePlan(packPlan(p)))
 const scene=createScene({plans,masks:[],roads,header:{bounds:worldBounds}})
 for(const {id,kind} of parcels){
  const stats=counts[kind]
  const p=plans.find(p=>p.building===id&&p.level===0)
  if(!p){
   faults.push({id,reason:'Потерянный корпус',diagnostics})
   continue
  }
  if(log.some(t=>t.id===id&&t.attempt>0))stats.retried++
  if(p.shape.length>1)stats.courts++
  if(!p.entry||!p.approach||!p.access){stats.rejected++;continue}
  try{
   assert.ok(p.uses.some(u=>u.kind===kind))
   assert.ok(inShape(p.anchor,p.shape))
   assert.equal(planAt(scene,p.access)?.id,p.id)
   assert.ok(traversable(scene,{sites:[]},p.approach,p.access,'unlocked'))
   const door=scene.byEntry.get(p.entry)
   assert.ok(door)
   assert.ok(traversable(scene,{sites:[],geo:{changes:{[door.id]:{open:true}}}},p.approach,p.access,'cart'))
   for(const other of scene.index.query(p.bounds)){
    if(other.level===p.level&&other!==p)assert.equal(overlap(p.shape,other.shape),0)
   }
   for(const road of roads.filter(r=>Math.abs(p.anchor.x-r.a.x)<100&&Math.abs(p.anchor.y-r.a.y)<100)){
    assert.equal(occupiesRoad(p.shape,road,2),false)
   }
   stats.approved++
  }catch(e){faults.push({id,reason:e.message})}
 }
}
const totals=Object.values(counts).reduce((a,v)=>{
 for(const [k,value] of Object.entries(v))a[k]=(a[k]||0)+value
 return a
},{})
const report={count,types:kinds.length,totals,counts,faults}
if(process.env.SEED_REPORT)writeFileSync(process.env.SEED_REPORT,JSON.stringify(report,null,2))
console.log('GEN-01 • геометрия входов и опорных точек',count,'семян ×',kinds.length,'типов',totals,'ошибок',faults.length)
if(faults.length)console.error(faults.slice(0,8))
assert.equal(faults.length,0)
for(const [kind,v] of Object.entries(counts))assert.equal(v.approved,count,'Недостающее назначение '+kind)
