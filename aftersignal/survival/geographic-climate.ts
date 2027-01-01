/** Versioned coarse GAME climate derived from immutable actual map metadata.
 * These bands are balancing constants, not measured local climatology,
 * altitude, ocean currents, forecast or a replacement for regional data. */
import type {Header} from '../worldgen/scene.ts'
export type GeographicClimate={version:1,latitude:number,terrain:string}
export function mappedClimateProfile(h:Header):GeographicClimate|undefined{
 if(h.kind!=='osm'||h.mode!=='map'||h.testFixture||!Number.isFinite(h.lat)||Math.abs(h.lat)>90)return
 return {version:1,latitude:h.lat,terrain:h.terrain}
}
export function matchesClimateProfile(v:unknown,h:Header){
 const expected=mappedClimateProfile(h)
 if(!expected||!v||typeof v!=='object')return false
 const q=v as Partial<GeographicClimate>
 return q.version===1&&q.latitude===expected.latitude&&q.terrain===expected.terrain
}
const bands=[
 // |latitude|, annual centre °C, seasonal amplitude °C, wet-front chance
 [0,27,1.2,.60],[23.5,23,4,.48],[30,20,6,.30],[40,14,9,.35],
 [55,7,12,.35],[66.5,-1,15,.42],[78,-11,16,.39],[90,-23,18,.24]
] as const
const mix=(a:number,b:number,q:number)=>a+(b-a)*q
/** A coarse latitude/hemisphere model with heat lag (July/January peak).
 * Existing seed and front engine supply weather variation and smooth change.
 * No claim of precise local climate from latitude alone. */
export function geographicClimate(p:GeographicClimate,calendarStart:number,elapsedDay:number){
 const lat=Math.max(0,Math.min(90,Math.abs(p.latitude)))
 let i=1;while(i<bands.length-1&&lat>bands[i][0])i++
 const a=bands[i-1],b=bands[i],q=(lat-a[0])/(b[0]-a[0])
 const centre=mix(a[1],b[1],q),amplitude=mix(a[2],b[2],q),chance=mix(a[3],b[3],q)
 const day=((calendarStart-1+elapsedDay)%365+365)%365+1,season=Math.cos(2*Math.PI/365*(day-202+(p.latitude<0?182.5:0)))
 const forest=p.terrain==='forest',city=p.terrain==='city',island=p.terrain==='island',polar=lat>=66.5
 const base=centre+amplitude*season*(island?.72:1)+(city?.6:forest?-1:0)
 return {polar,base,chance:Math.max(.15,Math.min(.78,chance+(forest?.07:island?.08:0)))}
}
