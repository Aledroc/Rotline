import manifest from '../geo/manifest.json' with {type:'json'}
import type {Header} from './scene.ts'
import {GENERATOR} from './spatial.ts'
import {locationKey} from '../earth.ts'

export const TRAINING='training'
export const OSM=manifest.areas
export const provisional=['city','rural','forest','island','polar'] as const
export const terrainNames:Record<string,string>={city:'Город',rural:'Посёлок',forest:'Лес',island:'Остров',polar:'Полярная зона'}
export function known(key:string):Header|undefined{
 for(const area of OSM)for(const mode of ['map','fill'] as const)if(area[mode].id===key)return area[mode] as Header
}
type Spot={mapped:boolean,lat:number,lon:number,terrain:string,dynamic?:boolean}
export function identify(key:string):Spot|undefined{
 if(key===TRAINING)return {mapped:true,lat:0,lon:0,terrain:TRAINING}
 const header=known(key)
 if(header)return {mapped:true,lat:header.lat,lon:header.lon,terrain:header.terrain}
 const osm=/^osm-(-?\d{1,2}(?:\.\d{1,4})?),(-?\d{1,3}(?:\.\d{1,4})?)~map$/.exec(key)
 if(osm){
  const lat=Number(osm[1]),lon=Number(osm[2])
  if(locationKey(lat,lon)===osm[1]+','+osm[2])return {mapped:true,dynamic:true,lat,lon,terrain:Math.abs(lat)>=66.5?'polar':'city'}
  return
 }
 const match=/^(-?\d{1,2}(?:\.\d{1,4})?),(-?\d{1,3}(?:\.\d{1,4})?)~(city|rural|forest|polar|island)$/.exec(key)
 if(match)return {mapped:false,lat:Number(match[1]),lon:Number(match[2]),terrain:match[3]}
}
export function worldCode(key:string){
 // Opaque public identifier of the terrain, not a credential and not an invitation.
 let a=0x811c9dc5,b=0x13579bdf
 for(const c of GENERATOR+'|'+(known(key)?.source??(identify(key)?.dynamic?'osm-live-v1':'synthetic'))+'|'+key){
  a=Math.imul(a^c.charCodeAt(0),16777619)
  b=Math.imul(b+c.charCodeAt(0),31)^a
 }
 return 'R'+GENERATOR+'-'+[a,b].map(n=>(n>>>0).toString(36).padStart(7,'0').toUpperCase()).join('-')
}
