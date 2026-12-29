import {preflight,verifyInteriors} from './plan-interiors.mjs'
import {readSnapshot,source,regions} from './osm-source.mjs'
import {extractLayer} from '../worldgen/osm.ts'
import {generate} from '../worldgen/generate.ts'
import {archive,unpack} from '../worldgen/pack.ts'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {writeFileSync,mkdirSync,readFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

// A new snapshot is an explicit choice. Never replace a live world's reference during play.
const file=process.argv[2]||'liechtenstein.osm.pbf'
const out=process.env.GEO_OUT||'geo'
const comparison=process.env.GEO_VERIFY==='1'
const dump=process.env.GEO_DEBUG
const all=await readSnapshot([{...source,file}])
const manifest={source,areas:[]}
const report={}
if(!comparison)mkdirSync(out,{recursive:true})
function publish(name,data){
 const path=join(out,name)
 if(comparison){assert.deepEqual(createHash('sha256').update(data).digest('hex'),
  createHash('sha256').update(readFileSync(path)).digest('hex'),name);return}
 writeFileSync(path+'.tmp',data)
 renameSync(path+'.tmp',path)
}
for(const region of regions){
 const {lat,lon,name,terrain}=region
 const seed='osm-'+lat+','+lon
 const start=performance.now()
 const layer=extractLayer(all,region)
 function build(mode){
  const result=generate(layer,{...region,kind:'osm',id:seed+'~'+mode,mode,seed,source:source.digest,date:source.date})
  const {map}=result.scene
  const interiors=preflight(result.scene,result.issues)
  console.log(map.header.id,'• валидация этажей',interiors)
  const reasons=['']
  const choices={}
  for(const a of result.attempts){
   if(!reasons.includes(a.cause))reasons.push(a.cause)
   const digits=choices[a.id]??''
   choices[a.id]=digits+reasons.indexOf(a.cause).toString(36)
  }
  report[map.header.id]={issues:result.issues,reasons,choices,interiors}
  if(dump){
   mkdirSync(dump,{recursive:true})
   writeFileSync(join(dump,terrain+'-'+mode+'.json'),JSON.stringify({
    issues:result.issues,attempts:result.attempts,campuses:result.campuses,header:map.header,routes:map.routes
   },null,2))
  }
  return map
 }
 const a=build('map'),b=build('fill')
 const data=archive(a,b)
 const bytes=gzipSync(JSON.stringify(data),{level:9})
 const loaded=JSON.parse(gunzipSync(bytes))
 for(const m of [a,b]){
  const stored=unpack(loaded,m.header.mode,true)
  verifyInteriors(stored,report[m.header.id].interiors)
  assert.deepEqual(stored.map.places,m.places)
  assert.deepEqual(stored.map.plans.map(p=>p.id),m.plans.map(p=>p.id))
 }
 const path=terrain+'.json.gz'
 publish(path,bytes)
 manifest.areas.push({path,sha256:createHash('sha256').update(bytes).digest('hex'),map:a.header,fill:b.header})
 console.log(name, 'кбайт',Math.round(bytes.length/1000),'контуры',a.header.count,
  'процедурные',b.header.modeled,'отрезки',a.roads.length,'мс',Math.round(performance.now()-start))
}
const log=JSON.stringify(report)+'\n'
manifest.reportDigest=createHash('sha256').update(log).digest('hex')
publish('report.json',log)
publish('manifest.json',JSON.stringify(manifest,null,2)+'\n')
console.log(comparison?'Пакеты совпали с контрольной сборкой':'Проверены планы и пути после упаковки')
