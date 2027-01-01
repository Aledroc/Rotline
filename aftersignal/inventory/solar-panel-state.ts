/** Fictional GDD §12 solar module. One deployed physical panel and at most one
 * existing 600 Wh reserve block. No real-world electrical installation advice. */
export const solarObject='solar-array',solarPowerPrefix='solar-power/'
export const solarPowerRoot=(root:string)=>solarPowerPrefix+root
export const solarMaxW=180,solarCapacityWh=600,solarEfficiency=.9,solarPublishTicks=300
export const solarL=.74,solarB=.51,solarHeight=.82
export type SolarMount={yaw:number,sampled:number,published:number,pendingWh:number,pendingDirt:number,pendingSnow:number,watts:number,shade:number,cloud:number,snow:number,wh?:number}
export type SolarLook={yaw:number,dirt:number,snow:number,connected:boolean}
export const solarAction=(option?:string)=>option==='solar-deploy'||option==='solar-attach'||option==='solar-detach'||option==='solar-clean'||option==='solar-fold'
const cl=(n:number)=>Math.max(0,Math.min(1,n))
export function solarWatts(sun:number,cloud:number,shade:number,dirt:number,snow:number,condition:number){return solarMaxW*cl(sun/.85)*(1-.78*cl(cloud))*(1-.85*cl(shade))*(1-.85*cl(dirt/100))*(1-cl(snow/100))*cl(condition/100)}
export function validSolarMount(r:SolarMount){
 return Number.isFinite(r.yaw)&&Number.isSafeInteger(r.sampled)&&r.sampled>=0&&Number.isSafeInteger(r.published)&&r.published>=0&&r.published<=r.sampled&&
 [r.pendingWh,r.pendingDirt,r.pendingSnow,r.watts,r.shade,r.cloud,r.snow].every(Number.isFinite)&&r.pendingWh>=0&&r.pendingWh<=solarCapacityWh&&Math.abs(r.pendingDirt)<=100&&Math.abs(r.pendingSnow)<=100&&r.watts>=0&&r.watts<=solarMaxW&&r.shade>=0&&r.shade<=1&&r.cloud>=0&&r.cloud<=1&&r.snow>=0&&r.snow<=100&&r.wh===undefined
}
