import raw from '../geo/places.json' with {type:'json'}
import {OSM} from './catalog.ts'
export type LonLat=[number,number]
export type Place={name:string,latin:string,region:string,river:string,country:string,point:LonLat}
const regionNames=new Intl.DisplayNames('ru',{type:'region'})
const countryName=(code:string)=>/^[A-Z]{2}$/.test(code)?regionNames.of(code)??code:code
const places:Place[]=(raw as [string,string,string,string,string,number,number][]).map(
 ([name,latin,code,region,river,lat,lon])=>({name,latin,country:countryName(code),region,river,point:[lon,lat]}))

// Retain the original bookmarks in existing saves.
const cities:Record<string,[number,number]>={
 Москва:[37.62,55.75],Казань:[49.12,55.79],Новосибирск:[82.92,55.03],Екатеринбург:[60.6,56.84],Минск:[27.56,53.9],Киев:[30.52,50.45],Алматы:[76.93,43.24],Париж:[2.35,48.86],Берлин:[13.4,52.52],Лондон:[-.13,51.51],Мадрид:[-3.7,40.42],Пекин:[116.4,39.9],Дели:[77.21,28.61],Каир:[31.24,30.04],Мехико:[-99.13,19.43],Чикаго:[-87.65,41.88],Бразилиа:[-47.88,-15.79],Канберра:[149.13,-35.28],Токио:[139.69,35.69],Краснодар:[38.98,45.04],Омск:[73.37,54.99],Самара:[50.15,53.2],Уфа:[55.97,54.74],Воронеж:[39.2,51.67],Пермь:[56.25,58],Тюмень:[65.53,57.15],'Санкт-Петербург':[30.35,59.93]}
for(const [name,point] of Object.entries(cities)){
 const found=places.find(p=>p.name===name&&Math.hypot(p.point[0]-point[0],p.point[1]-point[1])<.3)
 if(found)found.point=point
 else places.push({name,latin:'',country:'',region:'',river:'',point})
}
for(const {map} of OSM){
 const prior=places.find(p=>p.name===map.name)
 const point:LonLat=[map.lon,map.lat]
 if(prior)prior.point=point
 else places.push({name:map.name,latin:map.terrain==='city'?'Vaduz':'Schellenberg',country:'Лихтенштейн',region:'',river:'Рейн',point})
}
export const citiesList=places
const norm=(s:string)=>s.trim().toLowerCase().replaceAll('ё','е')
export function findPlaces(value:string){
 const key=norm(value)
 if(!key)return []
 const exact=places.filter(p=>norm(p.name)===key||norm(p.latin)===key)
 return exact.length?exact:places.filter(p=>norm(p.name).startsWith(key)||norm(p.latin).startsWith(key)).slice(0,20)
}
export function caption(p:Place){
 return [p.name,p.country,p.region,p.river&&'ближайшая крупная река — '+p.river].filter(Boolean).join(' · ')
}
export function coordinates(value:string):LonLat|undefined{
 const parts=value.trim().split(/\s*,\s*|\s+/)
 if(parts.length!==2||parts.some(s=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)))return
 const [a,b]=parts.map(Number)
 if(Number.isFinite(a+b)&&Math.abs(a)<=90&&Math.abs(b)<=180)return [b,a]
}
