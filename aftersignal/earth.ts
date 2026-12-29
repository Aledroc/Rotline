import {feature} from 'topojson-client'
import {geoContains} from 'd3-geo'
import atlas from 'world-atlas/countries-50m.json' with {type:'json'}
export const countries=feature(atlas as any,atlas.objects.countries as any) as unknown as GeoJSON.FeatureCollection
const land=feature(atlas as any,atlas.objects.land as any)
export function locationKey(lat:number,lon:number){
 if(!Number.isFinite(lat+lon)||Math.abs(lat)>90||Math.abs(lon)>180)return ''
 const a=+lat.toFixed(4),b=+lon.toFixed(4)
 return geoContains(land,[b,a])?[a,b].join(','):''
}
