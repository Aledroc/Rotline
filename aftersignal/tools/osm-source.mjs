import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {once} from 'node:events'
import parser from 'osm-pbf-parser'

export const source={
 date:'2026-12-28',name:'liechtenstein',license:'ODbL-1.0',
 url:'https://download.geofabrik.de/europe/liechtenstein/liechtenstein-261228.osm.pbf',
 digest:'83e3683f01fce4e289c6c37c2eb1f4cdcfed1bf4708d0ce9dba5d9b8aec4005a'
}
export const regions=[
 {name:'Вадуц',lat:47.141,lon:9.521,terrain:'city'},
 {name:'Шелленберг',lat:47.231,lon:9.546,terrain:'rural'}
]

/** Pass adjacent extracts together. Revisions and ODbL attribution travel with each package. */
export async function readSnapshot(files){
 if(!files.length||!files[0].date||files.some(s=>s.date!==files[0].date||s.license!=='ODbL-1.0'||!s.url))
  throw Error('Нужны согласованные дата снимка, источник и лицензия ODbL')
 const nodes=new Map(),ways=new Map(),relations=new Map()
 for(const {file,digest} of files.slice().sort((a,b)=>a.digest.localeCompare(b.digest))){
  const hash=createHash('sha256')
  for await(const bytes of createReadStream(file))hash.update(bytes)
  if(hash.digest('hex')!==digest)throw Error('Контрольная сумма PBF не совпадает с манифестом '+file)
  const stream=parser()
  const input=createReadStream(file)
  input.on('error',e=>stream.destroy(e))
  input.pipe(stream)
  stream.on('data',batch=>{
   for(const item of batch){
    const map=item.type==='node'?nodes:item.type==='way'?ways:relations
    if(!map.has(item.id)||item.info?.version>map.get(item.id).info?.version)map.set(item.id,item)
   }
  })
  await once(stream,'end')
 }
 return {nodes,ways,relations:[...relations.values()]}
}
