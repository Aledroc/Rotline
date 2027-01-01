import {floorOf} from '../interiors/layout.ts'
import {buildLiveScene} from '../worldgen/loader.ts'
import {archive,unpack} from '../worldgen/pack.ts'
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
process.env.ROTLINE_OSM_ENDPOINT='off'
process.env.ROTLINE_OSM_CACHE=mkdtempSync(join(tmpdir(),'rotline-bundle-'))
const registry='worldgen/osm-bundles.json',rows=JSON.parse(readFileSync(registry))
for(const row of rows.filter(r=>r.file.startsWith('volgograd'))){
 const key='osm-'+row.lat+','+row.lon+'~map'
 const {map}=await buildLiveScene(key,true,true)
 const data=archive(map,map)
 const scene=unpack(data,'map',true)
 data.interiorVersion=scene.interiorVersion
 data.floors=map.places.filter(p=>p.plan).map(p=>{
  const floor=floorOf(scene,scene.plans.get(p.plan))
  if(!floor)throw Error(p.plan)
  return floor
 })
 const bytes=gzipSync(JSON.stringify(data))
 row.archive=row.file.replace('.json.gz','.map.json.gz')
 row.archiveSha=createHash('sha256').update(bytes).digest('hex')
 row.source=map.header.source
 writeFileSync('geo/'+row.archive,bytes)
 console.log(key,bytes.length)
}
writeFileSync(registry,JSON.stringify(rows,null,2)+'\n')
