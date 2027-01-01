import bundles from './osm-bundles.json' with {type:'json'}
/** Only caller-canonical coordinates, never user-provided file paths. The
 * existence hint chooses a worker lane; the worker still verifies the bytes,
 * centre, date and checksum, and must not go online if a hinted file vanishes. */
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
type Centre={lat:number,lon:number}
export const osmCacheVersion='rotline-overpass-v1',defaultOsmEndpoint='https://overpass.private.coffee/api/interpreter'
export function osmSnapshotFile(v:Centre){
 const dir=resolve(process.env.ROTLINE_OSM_CACHE||join(dirname(resolve(process.env.SAVE||'world.json')),'.rotline-osm-cache'))
 const id=v.lat.toFixed(6)+','+v.lon.toFixed(6)
 return join(dir,createHash('sha256').update(osmCacheVersion+'\0'+id).digest('hex')+'.osm-snapshot')
}
export const bundleAt=(v:Centre)=>bundles.find(b=>b.lat===v.lat&&b.lon===v.lon)
export function bundledOsmCentre(v:Centre){
 const endpoint=process.env.ROTLINE_OSM_ENDPOINT?.trim()
 return !!bundleAt(v)&&(endpoint===undefined||endpoint===defaultOsmEndpoint||endpoint==='off')
}
export function localOsmCentre(v:Centre){return bundledOsmCentre(v)||existsSync(osmSnapshotFile(v))}
