/** Server/operator command only. Reuse an OSM cut-out instead of making
 * repeated public API requests; never delete existing world geometry. */
import {createHash} from 'node:crypto'
import {readFileSync,statSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {osmBounds,pinImportedOsm,serializeOsmExtract} from '../worldgen/osm-provider.ts'
if(process.argv[2]==='--bounds'){
 const centre={lat:Number(process.argv[3]),lon:Number(process.argv[4])}
 console.log(JSON.stringify(osmBounds(centre)));process.exit(0)
}
const [file,manifestFile]=process.argv.slice(2)
if(!file||!manifestFile)throw Error('Usage: node tools/import-osm-region.mjs input.osm.pbf|input.json[.gz] manifest.json')
const manifest=JSON.parse(readFileSync(manifestFile,'utf8'))
if(manifest.license!=='ODbL-1.0'||!/^([a-f0-9]{64})$/.test(manifest.sourceSha256??'')||!Number.isFinite(Date.parse(manifest.date)))throw Error('Нужны лицензия ODbL, SHA256 файла и дата источника')
if(!['overpass-json','osm-pbf'].includes(manifest.format)||!Number.isFinite(manifest.lat)||!Number.isFinite(manifest.lon))throw Error('Неверные формат/центр импорта')
const st=statSync(file)
if(!st.isFile()||st.size>32*1024*1024)throw Error('Сначала сделайте компактную вырезку Osmium; лимит входного файла 32 МиБ')
const bytes=readFileSync(file)
if(createHash('sha256').update(bytes).digest('hex')!==manifest.sourceSha256)throw Error('SHA256 файла не совпадает с манифестом')
let raw
if(manifest.format==='osm-pbf'){
 const {readSnapshot}=await import('./osm-source.mjs')
 const all=await readSnapshot([{file,date:manifest.date,digest:manifest.sourceSha256,license:manifest.license,url:manifest.sourceUrl}])
 raw=serializeOsmExtract(all,manifest.date)
}else raw=file.endsWith('.gz')?gunzipSync(bytes,{maxOutputLength:24*1024*1024}):bytes
process.env.SAVE ||= fileURLToPath(new URL('../../saves/world.json',import.meta.url))
const centre={lat:manifest.lat,lon:manifest.lon}
const result=await pinImportedOsm(centre,raw,manifest,manifest.date)
console.log(JSON.stringify({region:'osm-'+centre.lat+','+centre.lon+'~map',source:result.source,date:result.date,digest:result.digest,features:result.layer.features.length,roads:result.layer.roads.length,cached:result.cached,license:result.license}))
