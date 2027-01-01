import {columnFullSuffix,columnPatch,columnPatchSuffix,sameColumnShape,type ColumnVectors,type columnPrefix,type columnSnapshots} from './column-snapshots.ts'
import {nearFarMaxRadius,nearFarMinRadius,nearFarPadding} from './near-far-viewport.ts'

type Projection=NonNullable<ReturnType<typeof columnPrefix>>
type Common=NonNullable<ReturnType<ReturnType<typeof columnSnapshots>['capture']>>['common']
type Entity=Record<string,any>
type PublicWorld=Record<string,any>
export type NearFarViewer={id:string,x:number,y:number,radius:number,selected?:string}
type Cohort={key:string,ids:string[],selected:Set<string>,left:number,right:number,bottom:number,top:number}
type GroupState={version:number,membership:string,vector:ColumnVectors,ticks:number[][],history:Map<number,ColumnVectors>}
export type NearFarGroup={key:string,version:number,radius:number,full:(common:Common)=>string,prefixFor:(base:number|undefined,common:Common)=>string|undefined}
const period=10,cell=128,maxGroups=16,historyDepth=8,maxHistoryValues=512_000
// Stable native column layout. ONLY these continuous presentation numbers
// may be sampled farther away. All stance, HP, needs, fuel, vital, strike
// direction, optional structure and every other native column stay current.
// The focused codec test checks the actual named field layout and parity.
const temporal=[[0,1,12,13,14,15],[22,23],[28,29,30,31]] as const
const coords=[[0,1],[22,23],[28,29]] as const
export const nearFarTemporalColumns=temporal.flat()
const maxSpeed=32 // exceeds all current native prototype speeds (27.78 m/s)
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
const inside=(g:Cohort,x:unknown,y:unknown)=>finite(x)&&finite(y)&&x>=g.left&&x<=g.right&&y>=g.bottom&&y<=g.top
export function nearFarRequested(query:URLSearchParams,enabled:boolean){
 return enabled&&query.get('nearfar')==='1'&&query.get('columns')==='1'&&query.get('snapshot')==='1'&&query.get('control')==='2'&&query.get('pose')!=='1'&&query.get('flow')!=='1'&&query.get('aoi')!=='1'
}
function partition(viewers:readonly NearFarViewer[]){
 const groups=new Map<string,Cohort>()
 for(const v of viewers){
  if(!finite(v.x)||!finite(v.y)||!finite(v.radius)||v.radius<nearFarMinRadius||v.radius>nearFarMaxRadius)continue
  const radius=Math.min(nearFarMaxRadius,Math.ceil(v.radius/64)*64)+nearFarPadding
  const key=Math.floor(v.x/cell)+','+Math.floor(v.y/cell)+':'+radius
  let g=groups.get(key)
  if(!g){g={key,ids:[],selected:new Set(),left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};groups.set(key,g)}
  g.ids.push(v.id);if(v.selected)g.selected.add(v.selected)
  g.left=Math.min(g.left,v.x-radius);g.right=Math.max(g.right,v.x+radius)
  g.bottom=Math.min(g.bottom,v.y-radius);g.top=Math.max(g.top,v.y+radius)
 }
 return groups.size>maxGroups?undefined:groups
}
function prepared(source:PublicWorld,p:Projection){
 const keys=p.shape.keys
 if(!keys.every(v=>!!v))return
 if(source.vanPassengers!==undefined&&!Array.isArray(source.vanPassengers))return
 const ids=keys as string[][],rows:Entity[][]=[ids[0].map(id=>source.players[id]),source.mobs,source.roadVehicles??[]]
 if(rows.some((r,i)=>!Array.isArray(r)||r.length!==ids[i].length||r.some(v=>!v||typeof v!=='object'))||rows[2].some(v=>v.rearPassengers!==undefined&&!Array.isArray(v.rearPassengers)))return
 const seats=new Map<string,{vehicle:string,seat:number}>(),carIndex=new Map<string,number>(),passengers=new Map<string,string[]>()
 const place=(id:unknown,vehicle:string,seat:number)=>{
  if(typeof id!=='string'||!id)return
  seats.set(id,{vehicle,seat})
  const list=passengers.get(vehicle)??[];list.push(id);passengers.set(vehicle,list)
 }
 place(source.driver,'van',0)
 for(const [i,id] of (source.vanPassengers??[]).entries())place(id,'van',i+1)
 for(const [i,v] of rows[2].entries()){
  const id=ids[2][i];carIndex.set(id,i);place(v.driver,id,0);place(v.passenger,id,1)
  for(const [j,key] of (v.rearPassengers??[]).entries())place(key,id,j+2)
 }
 const playerIndex=new Map(ids[0].map((id,i)=>[id,i]))
 const sig=rows.map((r,gi)=>r.map((v,j)=>JSON.stringify(gi===0?
  [v.level,v.track?.lane,v.track?.deck,v.online,v.vital?.life,!!v.vital?.deceased,!!v.vital?.down,v.hp,seats.get(ids[0][j]),v.vehicleBelt,v.aiming,v.light,v.weaponCycle,v.weaponFault,v.motion?.crouch,v.vital?.drag]:
  gi===1?[v.level,v.track?.lane,v.track?.deck,v.hp,v.form,v.appearanceForm,v.arms,v.legs,v.grab?.target,v.strike?.target,v.fallUntil,v.stagger]:
  [v.level,v.track?.lane,v.track?.deck,v.driver,v.passenger,v.rearPassengers,v.revision,v.condition,v.openDoors,v.locked,v.serviceOpen,v.cargoOpen,v.gloveOpen,v.electricalLocked,v.feedLocked,v.heatLocked,v.oilLocked])))
 const invalid=(v:Entity)=>v.level!==undefined&&!Number.isSafeInteger(v.level)||v.track!==undefined&&(!v.track||typeof v.track.lane!=='string'||!Number.isSafeInteger(v.track.deck))
 const active=rows.map((r,gi)=>r.map(v=>!!(invalid(v)||(gi===0?
  v.aiming||v.reloading||v.weaponLoad||v.packing||v.job||v.vital?.job||v.vital?.drag||v.push||v.swing||v.vehicleBeltWork||v.vital?.down||v.vital?.deceased:
  gi===1?v.grab||v.strike||v.fallUntil||v.stagger||v.bashing:v.serviceOpen||v.cargoOpen||v.gloveOpen||v.openDoors?.length))))
 const topology=JSON.stringify([source.geo?.id,source.geo?.version,source.geo?.source,source.geo?.blocked,source.sites?.map((s:Entity)=>s.open),source.towLinks])
 return {ids,rows,sig,active,topology,seats,carIndex,passengers,playerIndex}
}
type Far={columns:(number|null)[][],ticks:number[][],sig:string[][]}
export function nearFarColumns(){
 let far:Far|undefined,sampleTick=-Infinity,lastTick=-Infinity,lastShape:Projection['shape']|undefined,lastActual:Projection|undefined,scene:unknown,revision=-1,topology='',serial=0
 let groups=new Map<string,GroupState>()
 function reset(){far=undefined;sampleTick=lastTick=-Infinity;lastShape=undefined;lastActual=undefined;scene=undefined;revision=-1;topology='';groups.clear()}
 function capture(source:PublicWorld,p:Projection,tick:number,viewers:readonly NearFarViewer[],geometry:unknown,geometryRevision:number){
  const frames=new Map<string,NearFarGroup>(),empty=()=>({frames,sampleTick,stats:{groups:0,farRows:0,historyValues:0}})
  if(!viewers.length||!geometry||!source.geo||!Number.isSafeInteger(tick)||!Number.isSafeInteger(geometryRevision)){reset();return empty()}
  const data=prepared(source,p),cohorts=partition(viewers)
  if(!data||!cohorts||!cohorts.size){reset();return empty()}
  // Unknown/duplicate identity is not a temporal projection. Existing native
  // column/full fallback still handles those snapshots exactly.
  const changed=!lastShape||!sameColumnShape(lastShape,p.shape)||scene!==geometry||revision!==geometryRevision||topology!==data.topology||tick<=lastTick
  if(changed)groups.clear()
  if(changed||!far||tick-sampleTick>=period){
   far={columns:p.columns.map(c=>c.slice()),ticks:data.rows.map(r=>r.map(()=>tick)),sig:data.sig.map(r=>r.slice())};sampleTick=tick
  }else{
   for(let gi=0;gi<3;gi++)for(let j=0;j<data.rows[gi].length;j++){
    const [x,y]=coords[gi],dt=tick-far.ticks[gi][j],a=p.columns[x][j],b=p.columns[y][j],u=far.columns[x][j],v=far.columns[y][j]
    const lastX=lastActual?.columns[x][j],lastY=lastActual?.columns[y][j]
    const jump=!finite(a)||!finite(b)||!finite(u)||!finite(v)||!finite(lastX)||!finite(lastY)||Math.hypot(a-u,b-v)>maxSpeed*dt/20+1||Math.hypot(a-lastX,b-lastY)>maxSpeed*(tick-lastTick)/20+.15
    const shapeChange=temporal[gi].some(k=>(p.columns[k][j]===null)!==(far!.columns[k][j]===null))
    if(data.active[gi][j]||data.sig[gi][j]!==far.sig[gi][j]||jump||shapeChange){
     for(const k of temporal[gi])far.columns[k][j]=p.columns[k][j]
     far.ticks[gi][j]=tick;far.sig[gi][j]=data.sig[gi][j]
    }
   }
  }
  lastTick=tick;lastShape=p.shape;lastActual=p;scene=geometry;revision=geometryRevision;topology=data.topology
  const next=new Map<string,GroupState>();let farRows=0,historyValues=0
  const totalTemporal=temporal.reduce((n,cols,i)=>n+cols.length*data.rows[i].length,0)
  const scalarCount=p.columns.reduce((n,row)=>n+row.length,0)
  for(const [key,g] of cohorts){
   const membership=g.ids.slice().sort().join(','),old=groups.get(key),fresh=!old||old.membership!==membership,previous=fresh?undefined:old.vector
   const members=new Set(g.ids),needed=new Set([...g.ids,...g.selected])
   const spatial=data.rows.map((r,gi)=>r.map((entity,j)=>{
    const [x,y]=coords[gi]
    const pos=inside(g,p.columns[x][j],p.columns[y][j])||inside(g,far!.columns[x][j],far!.columns[y][j])||!!previous&&inside(g,previous.columns[x][j],previous.columns[y][j])
    return pos||gi===0&&needed.has(data.ids[0][j])||gi===1&&(members.has(entity.grab?.target)||members.has(entity.strike?.target))
   }))
   // Force both sides of any relevant seat relationship, without trusting a
   // client-requested identity or introducing a private roster. The global
   // van is always current in ordinary common state, so its nearby occupants
   // are independently selected by their true authoritative positions.
   for(let j=0;j<data.rows[0].length;j++)if(spatial[0][j]){
    const seat=data.seats.get(data.ids[0][j]),i=seat?data.carIndex.get(seat.vehicle):undefined
    if(i!==undefined)spatial[2][i]=true
    if(seat?.vehicle==='van')for(const id of data.passengers.get('van')??[]){const k=data.playerIndex.get(id);if(k!==undefined)spatial[0][k]=true}
   }
   for(let j=0;j<data.rows[2].length;j++)if(spatial[2][j])for(const id of data.passengers.get(data.ids[2][j])??[]){
    const i=data.playerIndex.get(id);if(i!==undefined)spatial[0][i]=true
   }
   // Dense nearby cohorts retain exact ordinary columns and pay no second
   // projected history. This does not change any near state or roster.
   const potential=spatial.reduce((n,r,i)=>n+r.reduce((m,near,j)=>m+(!near&&!data.active[i][j]?temporal[i].length:0),0),0)
   if(potential<96||potential<totalTemporal*.20)continue
   const vector:ColumnVectors={columns:p.columns.slice(),shape:p.shape},ticks=data.rows.map(r=>r.map(()=>tick))
   for(let gi=0;gi<3;gi++){
    let copied=false
    for(let j=0;j<data.rows[gi].length;j++){
     if(fresh||spatial[gi][j]||data.active[gi][j]||far.ticks[gi][j]===tick)continue
     const prevTick=old?.ticks[gi][j]??-Infinity,older=!!previous&&prevTick>far.ticks[gi][j],chosen=older?previous!.columns:far.columns,at=older?prevTick:far.ticks[gi][j]
     if(tick-at>=period)continue
     const [x,y]=coords[gi]
     if(inside(g,chosen[x][j],chosen[y][j]))continue
     if(!copied){for(const k of temporal[gi])vector.columns[k]=p.columns[k].slice();copied=true}
     for(const k of temporal[gi]){
      const current=p.columns[k][j],sample=chosen[k][j]
      if(current!==null&&sample!==null)vector.columns[k][j]=sample
     }
     ticks[gi][j]=at;farRows++
    }
   }
   const history=fresh?new Map<number,ColumnVectors>():new Map(old.history)
   history.set(tick,vector);while(history.size>historyDepth)history.delete(history.keys().next().value!)
   historyValues+=history.size*scalarCount
   if(historyValues>maxHistoryValues){groups.clear();frames.clear();return empty()}
   const version=fresh?++serial:old.version,state={version,membership,vector,ticks,history};next.set(key,state)
   const prefixes=new Map<number,string|undefined>();let full:string|undefined
   const frame:NearFarGroup={key,version,radius:nearFarMaxRadius,
    full(common){return full??=common.full+columnFullSuffix(vector)},
    prefixFor(base,common){
     if(base===undefined||base>=tick)return undefined
     if(prefixes.has(base))return prefixes.get(base)
     if(prefixes.size>=8)return undefined
     const prior=history.get(base),shared=prior&&common.compactFor(base),patch=shared&&prior?columnPatch(prior,vector):undefined
     const prefix=shared&&patch!==undefined?shared+columnPatchSuffix(patch):undefined
     prefixes.set(base,prefix);return prefix
    }}
   for(const id of g.ids)frames.set(id,frame)
  }
  groups=next
  return {frames,sampleTick,stats:{groups:groups.size,farRows,historyValues}}
 }
 return {capture,reset}
}
