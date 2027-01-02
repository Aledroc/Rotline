import type {RoadVehicleKind} from './road-prototypes.ts'
import type {RoadCoolingRead} from './road-cooling.ts'
import type {VanStatus} from './van-resources.ts'
import {vehicleCoolingVent} from './vehicle-art.ts'

/** Actual coarse public thermal state only. The game derates at100C and
 * stalls at115C; >=105 avoids inventing heat from rounding a cold fault.
 * Steam requires the existing actual published coolantLeak (which proves
 * fluid still remains). No invented pressure vent or dry-engine steam. */
const strength=(temp:number)=>Math.max(0,Math.min(1,(temp-100)/15))
export function roadSteamAmount(c:RoadCoolingRead|undefined){
 if(!c||!Number.isFinite(c.tempC)||c.tempC<105||!c.coolantLeak)return 0
 return strength(c.tempC)
}
export function vanSteamAmount(s:Pick<VanStatus,'engineTempC'|'coolantMl'|'coolantLeak'>|undefined){
 const temp=s?.engineTempC
 if(!s||typeof temp!=='number'||!Number.isFinite(temp)||temp<105||!Number.isFinite(s.coolantMl)||s.coolantMl<=0||!s.coolantLeak)return 0
 return strength(temp)
}
let plume:OffscreenCanvas|HTMLCanvasElement|undefined
function softPuff(){
 if(plume)return plume
 const size=36,img=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(size,size):Object.assign(document.createElement('canvas'),{width:size,height:size}),c=img.getContext('2d') as CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D|null
 if(!c)return
 const g=c.createRadialGradient(size*.48,size*.53,1,size*.5,size*.5,size*.49)
 g.addColorStop(0,'rgba(215,226,217,.82)');g.addColorStop(.36,'rgba(205,219,210,.62)');g.addColorStop(.72,'rgba(183,200,192,.25)');g.addColorStop(1,'rgba(165,188,177,0)')
 c.fillStyle=g;c.fillRect(0,0,size,size);plume=img;return plume
}
function phase(key:string){let n=2166136261;for(let i=0;i<key.length;i++)n=Math.imul(n^key.charCodeAt(i),16777619);return (n>>>0)%997/997}
/** At most four soft native steam puffs per actually affected visible
 * vehicle. One shared tiny bitmap; no per-ID state, no model-cache keys,
 * no simulation/fire/hit masks. Caller uses the existing exterior clip. */
export function paintVehicleSteam(c:CanvasRenderingContext2D,x:number,y:number,zoom:number,kind:'van'|RoadVehicleKind,yaw:number,camera:number,open:boolean,amount:number,time:number,key:string){
 if(!Number.isFinite(amount)||amount<=0||!Number.isFinite(x+y+zoom+time)||zoom<=0)return 0
 const v=vehicleCoolingVent(kind,yaw,camera,open);if(!v?.visible)return 0
 const image=softPuff();if(!image)return 0
 const offset=phase(key),age0=time*.73+offset,power=Math.min(1,amount),base=c.globalAlpha
 const sx=x+v.x*zoom,sy=y+v.y*zoom
 let count=0;c.save()
 for(let i=3;i>=0;i--){
  const age=((age0+i*.25)%1+1)%1,spread=.095+age*.205,alpha=power*(.18+.36*Math.sin(age*Math.PI))*(1-age*.66)
  if(alpha<.025)continue
  const drift=(Math.sin(age*3.1+i*2.07+offset*3)*.10+.07)*age
  const px=sx+drift*zoom,py=sy-(.065+age*.84)*zoom,w=spread*zoom*2,h=w*(.78+age*.18)
  c.globalAlpha=base*alpha;c.drawImage(image,px-w*.5,py-h*.5,w,h);count++
 }
 c.restore();return count
}
