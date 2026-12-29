import geo from 'geographiclib-geodesic'
import {cm,type XY} from './spatial.ts'

export type Location={lat:number,lon:number}
export const origin={x:1024,y:1024}
const rad=Math.PI/180
const ellipsoid=geo.Geodesic.WGS84
const valid=({lat,lon}:Location)=>Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180
export const unwrap=(lon:number,centre:number)=>centre+((lon-centre+180)%360+360)%360-180

/** Azimuthal equidistant on the ellipsoid, valid at either pole and across 180°. */
export function projector(centre:Location,base:XY=origin){
 if(!valid(centre)||!Number.isFinite(base.x+base.y))throw RangeError('Неверный центр проекции')
 const {lat,lon}=centre
 function project(p:Location):XY{
  if(!valid(p))throw RangeError('Координата вне WGS84')
  const inv=ellipsoid.Inverse(lat,lon,p.lat,unwrap(p.lon,lon))
  const a=inv.azi1!*rad
  return {x:cm(base.x+inv.s12!*Math.sin(a)),y:cm(base.y+inv.s12!*Math.cos(a))}
 }
 function unproject(q:XY):Location{
  const x=q.x-base.x,y=q.y-base.y
  if(!Number.isFinite(x+y))throw RangeError('Неверная локальная позиция')
  if(!x&&!y)return {lat,lon}
  const dest=ellipsoid.Direct(lat,lon,Math.atan2(x,y)/rad,Math.hypot(x,y))
  return {lat:dest.lat2!,lon:dest.lon2!}
 }
 return {project,unproject}
}
export function geodesic(a:Location,b:Location){
 if(!valid(a)||!valid(b))throw RangeError('Координата вне WGS84')
 return ellipsoid.Inverse(a.lat,a.lon,b.lat,b.lon).s12!
}

/** Move a whole group between local references. Preserve speed and rotate north. */
export function reproject<T extends XY & {angle:number,vx:number,vy:number}>(points:T[],from:Location,to:Location){
 const a=projector(from),b=projector(to)
 return points.map(p=>{
  const q=b.project(a.unproject(p))
  const east=b.project(a.unproject({...p,x:p.x+100}))
  const angle=Math.atan2(east.y-q.y,east.x-q.x)
  return {...p,...q,angle:p.angle+angle,vx:p.vx*Math.cos(angle)-p.vy*Math.sin(angle),vy:p.vx*Math.sin(angle)+p.vy*Math.cos(angle)}
 })
}
