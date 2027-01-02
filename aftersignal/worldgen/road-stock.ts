import type {World} from '../sim.ts'
import type {Thing} from '../inventory/model.ts'
import {touch} from '../inventory/ledger.ts'
import {usesGddVehicleClasses} from './road-prototypes.ts'
import {stream} from './spatial.ts'
import {roadElectricalPart,roadServiceSlots} from './road-electrical.ts'
import {roadFan,roadRadiator} from './road-cooling.ts'
import {roadOilFilter} from './road-oil.ts'
import {roadFrontGlassPart} from './road-front-glass.ts'
import {roadRearGlassPart,roadRearGlassSlots} from './road-rear-glass.ts'
import {roadWindowPart,roadWindowSlots} from './road-windows.ts'
import {roadHeadlightPart,roadLampSides} from './road-headlights.ts'
import {roadWheelPart,syncRoadWheelCondition} from './road-wheels.ts'
import {wheelSlots} from './van-wheels.ts'
import {setTyrePressure} from './tyre-pressure-state.ts'

/** GDD §11 initial ordinary-car availability, independent of placement,
 * model, seeded stock, loot and the later key/access roll. These are
 * probabilities; a finite district need not contain every category. */
export const roadStockBucket=(draw:number)=>draw<12?'ready':draw<40?'simple':draw<75?'repair':draw<95?'donor':'burned'
export const roadStockDraw=(seed:string,id:string)=>Math.floor(stream(seed,'road-condition',id)()*100)
// A simple ordinary fault is genuinely serviceable at the parked car;
// portable road refuelling is not yet a native action.
const simpleFaults=['starter','charge'] as const
const repairFaults=['fuel','charge','starter','plugs','pump','oil'] as const
export type RoadStockFault=typeof repairFaults[number]
export function roadStockFaults(seed:string,id:string,category:'simple'|'repair'):RoadStockFault[]{
 const random=stream(seed,'road-condition-fault',id)
 if(category==='simple')return [simpleFaults[Math.floor(random()*simpleFaults.length)]]
 const pool=[...repairFaults],count=2+Math.floor(stream(seed,'road-condition-repair-count',id)()*2),out:RoadStockFault[]=[]
 for(let i=0;i<count;i++)out.push(...pool.splice(Math.floor(random()*pool.length),1))
 return out
}
/** Called only by explicit fresh mapped district creation, AFTER existing
 * physical installed identities were generated and scripted V17 was selected.
 * Nothing is added, removed, rerolled, or altered at restore/ordinary tick. */
export function prepareRoadStock(w:World){
 const s=w.store;if(!s||!w.geo||!usesGddVehicleClasses(w)||!w.roadVehicles?.length)return
 const seed=w.geo.seed,fleet=w.roadVehicles.filter(v=>v.id!==w.campaign.convoy?.vehicle),starter=fleet.find(v=>v.id.endsWith('/1'))??fleet[0]
 for(const v of fleet){
  if(v===starter)continue // actual starter chosen by the existing legal parking algorithm
  const bucket=roadStockBucket(roadStockDraw(seed,v.id));if(bucket==='ready')continue
  const changed:Thing[]=[]
  const part=(p:Thing|undefined,n:number)=>{if(!p)throw Error('Missing installed road stock part '+v.id);p.durability=n;changed.push(p);return p}
  const charge=(n:number)=>{const b=roadElectricalPart(s,v,'battery');if(!b)throw Error('Missing installed road stock battery '+v.id);b.charge=n;changed.push(b)}
  const oil=s.roadOil?.[v.id],cool=s.roadCooling?.[v.id];if(!oil||!cool)throw Error('Missing installed road stock systems '+v.id)
  const fault=(name:RoadStockFault)=>{
   if(name==='fuel')v.fuelMl=0
   else if(name==='charge')charge(10)
   else if(name==='oil')oil.oil=0
   else part(roadElectricalPart(s,v,name),8)
  }
  if(bucket==='simple'||bucket==='repair')for(const name of roadStockFaults(seed,v.id,bucket))fault(name)
  else if(bucket==='donor'){
   // Heavy native faults, but real independent useful components remain
   // installed (wheels, glazing, several electrical parts, body hardware).
   v.condition=28;v.fuelMl=0;oil.engine=5;part(roadElectricalPart(s,v,'battery'),0);charge(0)
  }else{
   // Real ruined native components, not an artificial permanent gameplay
   // block or currently burning fire. Positive cosmetic scorch history
   // survives existing mechanical repairs; no invented smoke/heat.
   v.burned=true;v.condition=0;v.fuelMl=0;oil.engine=0;oil.oil=0;cool.coolant=0
   for(const k of roadServiceSlots)part(roadElectricalPart(s,v,k),0)
   charge(0);part(roadRadiator(s,v),0);part(roadFan(s,v),0);part(roadOilFilter(s,v),0)
   part(roadFrontGlassPart(s,v),0)
   for(const k of roadRearGlassSlots(v.kind))part(roadRearGlassPart(s,v,k),0)
   for(const k of roadWindowSlots(v.kind))part(roadWindowPart(s,v,k),0)
   for(const k of roadLampSides)part(roadHeadlightPart(s,v,k),0)
   for(const k of wheelSlots)setTyrePressure(part(roadWheelPart(s,v,k),0),0)
   syncRoadWheelCondition(s,v)
  }
  // These are newly created installed identities. Revisions reflect only
  // the actual changed parts; no new generation/item root or key mutation.
  if(changed.length)touch(s,...changed)
 }
}
