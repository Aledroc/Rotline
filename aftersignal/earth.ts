import {feature} from 'topojson-client'
import {geoContains,geoDistance,geoInterpolate} from 'd3-geo'
import atlas from '#atlas'
export const countries=feature(atlas as any,atlas.objects.countries as any) as unknown as GeoJSON.FeatureCollection
const land=feature(atlas as any,atlas.objects.land as any) as unknown as GeoJSON.FeatureCollection<GeoJSON.MultiPolygon>
type LonLat=[number,number]

/** Accept pre-v9 save names byte for byte, including the eastern edge of the atlas. */
export function legacyLocationKey(lat:number,lon:number){
 if(!Number.isFinite(lat+lon)||Math.abs(lat)>90||Math.abs(lon)>180)return ''
 const a=+lat.toFixed(4),b=+lon.toFixed(4)
 return geoContains(land,[b,a])?[a,b].join(','):''
}

export function locationKey(lat:number,lon:number){
 if(!Number.isFinite(lat+lon)||Math.abs(lat)>90||Math.abs(lon)>180)return ''
 const a=+lat.toFixed(4)
 let b=+lon.toFixed(4)
 if(b===180)b=-180
 if(Math.abs(a)===90)b=0
 // Natural Earth closes Antarctica along the map cut, slightly short of the pole.
 // Sample its innermost parallel when the coordinate falls in that numerical cap.
 return geoContains(land,[b,Math.max(a,-89.99)])?[a,b].join(','):''
}

/** A suggestion, never a silent relocation. The atlas is a coarse coastline. */
export function nearestLand(lat:number,lon:number){
 if(!Number.isFinite(lat+lon)||Math.abs(lat)>90||Math.abs(lon)>180)return
 const p:LonLat=[lon,lat]
 const requested=locationKey(lat,lon)
 if(requested)return {key:requested,km:0}
 let best=Infinity,edge:[LonLat,LonLat]|undefined
 for(const f of land.features)for(const polygon of f.geometry.coordinates){
  const ring=polygon[0] as LonLat[]
  for(let i=1;i<ring.length;i++){
   const a=ring[i-1],b=ring[i]
   const d=geoDistance(a,p)
   if(d>best+geoDistance(a,b))continue
   const at=geoInterpolate(a,b)
   let l=0,r=1
   for(let j=0;j<12;j++){
    const u=(l*2+r)/3,v=(l+r*2)/3
    if(geoDistance(p,at(u))<geoDistance(p,at(v)))r=v
    else l=u
   }
   const q=at((l+r)/2) as LonLat
   const range=geoDistance(p,q)
   if(range<best){best=range;edge=[q,a]}
  }
 }
 if(!edge)return
 for(const [x,y] of edge)for(const size of [.0005,.002,.01,.05,.25]){
  for(let j=0;j<8;j++){
   const a=j*Math.PI/4
   const lon=((x+size*Math.cos(a)+540)%360)-180,lat=y+size*Math.sin(a)
   const key=locationKey(lat,lon)
   if(key)return {key,km:Math.round(geoDistance([lon,lat],p)*63710)/10}
  }
 }
}
