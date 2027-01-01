import type {World} from '../sim.ts'
import type {Scene,Position} from './scene.ts'
import {conditions} from '../survival/conditions.ts'
import {vehicleGroundSurface} from './vehicle-suspension.ts'
import {isSoftRoad} from './vehicle-tread-surface.ts'
import type {RoadVehicleKind} from './road-prototypes.ts'
import {gddWetBrake,gddDryBrake} from './vehicle-driving-spec.ts'
export {gddDryBrake,gddWetBrake,gddSedanCeiling} from './vehicle-driving-spec.ts'
/** Native fixed-step grip. Ratios relative to a healthy dry asphalt axle;
 * GDD 11.3 sedan: dry 7 m/s², wet 4.5 m/s². Grip is not an additional
 * wheel simulation or imported foreign physics. Shared immutable table
 * rows avoid allocating handling objects per driving tick. */
export type GripTerrain='paved'|'gravel'|'earth'|'ice'
export type VehicleTraction=Readonly<{terrain:GripTerrain,wet:boolean,accel:number,brake:number,speed:number,coast:number,lateral:number}>
type GripNumbers=readonly [accel:number,brake:number,speed:number,coast:number,lateral:number]
const dry:[GripNumbers,GripNumbers,GripNumbers,GripNumbers,GripNumbers]=[[1,1,1,1,7],[.78,5.5/7,.83,1.18,5.5],[.66,4.7/7,.69,1.44,4.3],[.34,1.6/7,.40,.65,1.6],[.81,5.1/7,.79,1.29,4.8]]
const wet:[GripNumbers,GripNumbers,GripNumbers,GripNumbers,GripNumbers]=[[.84,gddWetBrake/gddDryBrake,.89,1.02,4.5],[.61,4.2/7,.69,1.31,4.2],[.44,2.9/7,.48,1.65,2.9],[.26,1.6/7,.34,.65,1.6],[.64,3.8/7,.63,1.40,3.8]]
const kinds:GripTerrain[]=['paved','gravel','earth','ice','earth']
const levels=100,wetThreshold=.15
const table=dry.map((row,i)=>Array.from({length:levels+1},(_,n)=>{const blend=n/levels,mix=(k:number)=>row[k]+(wet[i][k]-row[k])*blend
 return Object.freeze({terrain:kinds[i],wet:n===levels,accel:mix(0),brake:mix(1),speed:mix(2),coast:mix(3),lateral:mix(4)})}))
const gravel=new Set(['gravel','fine_gravel','compacted','pebblestone'])
const ice=new Set(['ice','snow','winter_road'])
/** Missing surface on an actual OSM road uses the existing project paved
 * inference. Outside a road is earth, not silently asphalt. Explicit
 * frozen surfaces and actual cold precipitation use the ice profile. */
export function tractionFor(surface:string|undefined,rain:number,tempC:number,kind?:RoadVehicleKind):VehicleTraction{
 const n=Math.max(0,Math.min(levels,Math.round((Number.isFinite(rain)?rain:0)/wetThreshold*levels))),frozen=ice.has(surface??'')||tempC<=0&&rain>=wetThreshold
 const terrain=frozen?3:surface!==undefined&&gravel.has(surface)?1:surface===undefined||isSoftRoad(surface)?kind==='suv'?4:2:0
 return table[terrain][n]
}
export function vehicleTraction(w:World,scene:Scene,v:Position,kind?:RoadVehicleKind){
 // The already cached environmental exposure sample is shared between all
 // drivers. The existing per-pose road query is reused by suspension too.
 const env=conditions(w);return tractionFor(vehicleGroundSurface(scene,v),env.rain,env.tempC,kind)
}
