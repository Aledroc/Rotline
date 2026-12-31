/** On-demand OpenStreetMap data. The default or explicitly configured
 * operator's Overpass endpoint is the ONLY network destination. No requests
 * from user-provided URLs, no automatic public-service rotation or synthetic
 * fallback. Call from the existing two-at-a-time district generation worker. */
import {createHash,randomBytes} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readFile,mkdir,open,readdir,stat,link,unlink} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {projector,unwrap,type Location} from './geo.ts'
import {worldBounds,grow} from './spatial.ts'
import {extractLayer,type Layer,type Node,type Way,type Relation,type Tags} from './osm.ts'
import {fuelTag} from './fuel-sites.ts'
import {osmCacheVersion as queryVersion,defaultOsmEndpoint as defaultEndpoint,osmSnapshotFile,bundledOsmCentre} from './osm-cache-path.ts'

export const osmAttribution='© OpenStreetMap contributors',osmLicense='ODbL-1.0',osmCopyright='https://www.openstreetmap.org/copyright'
const margin=48,rawLimit=24*1024*1024,headLimit=4096,elementLimit=250000,refLimit=1500000,timeoutMs=25000
const maxActive=2,defaultCacheBytes=512*1024*1024,defaultCacheFiles=64
export type OsmErrorCode='NOT_CONFIGURED'|'BUSY'|'HTTP'|'TIMEOUT'|'LIMIT'|'INVALID'|'CACHE'
export class OsmProviderError extends Error{
 code:OsmErrorCode;status?:number
 constructor(code:OsmErrorCode,message:string,status?:number){super(message);this.name='OsmProviderError';this.code=code;this.status=status}
}
export type OsmSnapshot={layer:Layer,digest:string,date:string,source:'openstreetmap'|'fixture',attribution:string,license:string,licenseUrl:string,cached:boolean,elements:number,testFixture?:true,imported?:OsmImportReceipt}
type Bounds=[south:number,west:number,north:number,east:number]
type All={nodes:Map<number,Node>,ways:Map<number,Way>,relations:Relation[]}
type Parsed={all:All,date:string,elements:number,testFixture:boolean}
export type OsmImportReceipt={sourceUrl:string,sourceSha256:string,format:'overpass-json'|'osm-pbf',coverage:Bounds[]}
type CacheHead={version:string,centre:Location,digest:string,date:string,bytes:number,attribution:string,license:string,imported?:OsmImportReceipt}
const err=(code:OsmErrorCode,message:string,status?:number)=>new OsmProviderError(code,message,status)
const validCentre=(v:Location)=>v&&Number.isFinite(v.lat)&&Number.isFinite(v.lon)&&Math.abs(v.lat)<=90&&Math.abs(v.lon)<=180
const roundDown=(x:number)=>Math.floor(x*1e7)/1e7,roundUp=(x:number)=>Math.ceil(x*1e7)/1e7
function normalize(v:Location):Location{
 if(!validCentre(v))throw err('INVALID','Некорректная точка OSM (WGS84)')
 return {lat:Number(v.lat.toFixed(6)),lon:Number(v.lon.toFixed(6))}
}
/** Geodesic 2048m square + 48m margin. Sample boundary extrema in the
 * existing ellipsoidal projection, split the WGS84 date line rather than
 * requesting almost the entire Earth. A square that contains a pole covers
 * all longitudes only in its tiny polar latitude band. */
export function osmBounds(centre:Location):Bounds[]{
 centre=normalize(centre)
 const b=grow(worldBounds,margin),projection=projector(centre),samples:Location[]=[]
 for(let i=0;i<=64;i++){
  const x=b.left+(b.right-b.left)*i/64,y=b.bottom+(b.top-b.bottom)*i/64
  samples.push(projection.unproject({x,y:b.bottom}),projection.unproject({x,y:b.top}),projection.unproject({x:b.left,y}),projection.unproject({x:b.right,y}))
 }
 const northPole=projection.project({lat:90,lon:centre.lon}),southPole=projection.project({lat:-90,lon:centre.lon})
 const inBox=(q:{x:number,y:number})=>q.x>=b.left&&q.x<=b.right&&q.y>=b.bottom&&q.y<=b.top
 const nPole=inBox(northPole),sPole=inBox(southPole)
 // Tiny outward allowance for sampled curve extrema and projection rounding,
 // not another region. Existing extractor clips to its exact metric buffer.
 const south=sPole?-90:Math.max(-90,roundDown(Math.min(...samples.map(q=>q.lat))-.000002)),north=nPole?90:Math.min(90,roundUp(Math.max(...samples.map(q=>q.lat))+.000002))
 if(nPole||sPole)return [[south,-180,north,180]]
 let west=roundDown(Math.min(...samples.map(q=>unwrap(q.lon,centre.lon)))-.000002),east=roundUp(Math.max(...samples.map(q=>unwrap(q.lon,centre.lon)))+.000002)
 if(east-west>=360)return [[south,-180,north,180]]
 if(west< -180)return [[south,Math.max(-180,west+360),north,180],[south,-180,north,Math.min(180,east)]]
 if(east>180)return [[south,Math.max(-180,west),north,180],[south,-180,north,Math.min(180,east-360)]]
 west=Math.max(-180,west);east=Math.min(180,east)
 return [[south,west,north,east]]
}
const functional=['amenity','healthcare','shop','office','tourism','railway','leisure','craft']
const functionKeys=['','disused:','abandoned:'].flatMap(prefix=>functional.map(k=>prefix+k))
const areaKeys=['building','building:part','natural','water','waterway','landuse',...functionKeys]
// Query only geometry/roles used by the existing extractor. Recurse through
// returned member paths AND referenced nodes; no cropped geometry, centre
// approximations or contributor/user metadata request.
export function osmQuery(centre:Location){
 const rows:string[]=[]
 for(const bounds of osmBounds(centre)){
  const box='('+bounds.map(x=>x.toFixed(7)).join(',')+')'
  for(const key of ['highway',...new Set(areaKeys)])rows.push('way["'+key+'"]'+box+';')
  for(const key of ['entrance',...functionKeys])rows.push('node["'+key+'"]'+box+';')
  rows.push('relation["type"="building"]'+box+';')
  for(const key of new Set(areaKeys))rows.push('relation["type"="multipolygon"]["'+key+'"]'+box+';')
 }
 return '[out:json][timeout:20][maxsize:134217728];\n(\n'+rows.join('\n')+'\n);\n(._;>>;);\nout body qt;'
}
const keepKeys=new Set([...areaKeys,'type','entrance','level','building:min_level','building:levels','building:levels:underground','roof:height','min_height','height','highway','motor_vehicle','motorcar','access','foot','tunnel','bridge','layer','width','surface','oneway','junction','maxheight','area','disused','abandoned','demolished','construction'])
const integerId=(x:unknown):x is number=>Number.isSafeInteger(x)&&Number(x)>0
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
function tags(raw:unknown):Tags{
 const result:Tags=Object.create(null)
 if(record(raw))for(const [k,value] of Object.entries(raw))if((keepKeys.has(k)||fuelTag(k))&&typeof value==='string'&&value.length<=4096)result[k]=value
 return result
}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
/** Lossless geometry/reference conversion in the existing OSM extractor
 * shape; ignore unnecessary names/contact tags, preserve exact native ids.
 * Truncated Overpass output is an error, never claimed to be a complete city. */
export function parseOverpass(raw:string|Uint8Array):Parsed{
 const bytes=typeof raw==='string'?Buffer.byteLength(raw):raw.byteLength
 if(bytes>rawLimit)throw err('LIMIT','Ответ OSM превышает 24 МиБ')
 let value:unknown;try{value=JSON.parse(typeof raw==='string'?raw:Buffer.from(raw).toString('utf8'))}catch{throw err('INVALID','Провайдер OSM вернул неверный JSON')}
 if(!record(value)||value.remark||!record(value.osm3s)||typeof value.osm3s.timestamp_osm_base!=='string'||!Number.isFinite(Date.parse(value.osm3s.timestamp_osm_base))||!Array.isArray(value.elements))throw err('INVALID','OSM snapshot неполный или без даты источника')
 if(value.elements.length>elementLimit)throw err('LIMIT','Слишком много элементов OSM в районе')
 const testFixture=value.generator==='ROTLINE_TEST_FIXTURE'
 if(testFixture&&process.env.ROTLINE_OSM_TEST_FIXTURE!=='1')throw err('INVALID','Тестовый снимок OSM запрещён вне теста')
 const date=new Date(Date.parse(value.osm3s.timestamp_osm_base)).toISOString(),nodes=new Map<number,Node>(),ways=new Map<number,Way>(),relations=new Map<number,Relation>()
 let refs=0
 for(const e of value.elements){
  if(!record(e)||!integerId(e.id))throw err('INVALID','Неверный идентификатор элемента OSM')
  const t=tags(e.tags)
  if(e.type==='node'){
   if(typeof e.lat!=='number'||typeof e.lon!=='number'||!validCentre({lat:e.lat,lon:e.lon}))throw err('INVALID','Узел OSM без координат')
   const old=nodes.get(e.id);if(old&&(old.lat!==e.lat||old.lon!==e.lon))throw err('INVALID','Противоречивые координаты узла OSM')
   nodes.set(e.id,{type:'node',id:e.id,lat:e.lat,lon:e.lon,tags:{...old?.tags,...t}})
  }else if(e.type==='way'){
   if(!Array.isArray(e.nodes)||e.nodes.length<1||!e.nodes.every(integerId))throw err('INVALID','Путь OSM без ссылок на узлы')
   refs+=e.nodes.length;const old=ways.get(e.id);if(old&&!same(old.refs,e.nodes))throw err('INVALID','Противоречивые ссылки пути OSM')
   ways.set(e.id,{type:'way',id:e.id,refs:e.nodes,tags:{...old?.tags,...t}})
  }else if(e.type==='relation'){
   if(!Array.isArray(e.members)||!e.members.every(m=>record(m)&&['node','way','relation'].includes(String(m.type))&&integerId(m.ref)&&typeof m.role==='string'))throw err('INVALID','Отношение OSM без состава')
   refs+=e.members.length;const members=e.members.map(m=>({type:String(m.type),id:m.ref as number,role:m.role as string})),old=relations.get(e.id)
   if(old&&!same(old.members,members))throw err('INVALID','Противоречивые члены отношения OSM')
   relations.set(e.id,{type:'relation',id:e.id,members,tags:{...old?.tags,...t}})
  }else throw err('INVALID','Неподдерживаемый элемент OSM')
  if(refs>refLimit)throw err('LIMIT','Слишком много ссылок OSM в районе')
 }
 for(const w of ways.values())if(w.refs.some(id=>!nodes.has(id)))throw err('INVALID','Неполный OSM snapshot: отсутствует узел пути')
 for(const r of relations.values())if(r.members.some(m=>!(m.type==='node'?nodes:m.type==='way'?ways:relations).has(m.id)))throw err('INVALID','Неполный OSM snapshot: отсутствует член отношения')
 return {all:{nodes,ways,relations:[...relations.values()]},date,elements:nodes.size+ways.size+relations.size,testFixture}
}
const sha=(raw:Uint8Array|string)=>createHash('sha256').update(raw).digest('hex')
const loopback=(u:URL)=>['localhost','127.0.0.1','[::1]'].includes(u.hostname)
function configuredEndpoint(){
 const configured=process.env.ROTLINE_OSM_ENDPOINT?.trim()??defaultEndpoint
 if(!configured||configured==='off')throw err('NOT_CONFIGURED','Провайдер OpenStreetMap не настроен на сервере')
 let u:URL;try{u=new URL(configured)}catch{throw err('NOT_CONFIGURED','Неверный адрес настроенного провайдера OSM')}
 if(!(u.protocol==='https:'||u.protocol==='http:'&&loopback(u)&&/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\//i.test(configured))||u.username||u.password||u.search||u.hash||!u.hostname||!u.pathname.endsWith('/interpreter'))throw err('NOT_CONFIGURED','Провайдер OSM должен быть доверенным HTTPS /interpreter (HTTP только loopback)')
 return u
}
const codeOf=(error:unknown)=>record(error)&&typeof error.code==='string'?error.code:''
function checkedImport(value:unknown,centre:Location):OsmImportReceipt{
 if(!record(value)||typeof value.sourceUrl!=='string'||value.sourceUrl.length>512||typeof value.sourceSha256!=='string'||!(/^[a-f0-9]{64}$/).test(value.sourceSha256)||!['overpass-json','osm-pbf'].includes(String(value.format))||!Array.isArray(value.coverage)||value.coverage.length<1||value.coverage.length>16)throw err('INVALID','Неверный манифест импорта OSM')
 let source:URL;try{source=new URL(value.sourceUrl)}catch{throw err('INVALID','Неверный источник импорта OSM')}
 if(source.protocol!=='https:'||source.username||source.password||source.search||source.hash)throw err('INVALID','Источник импорта должен быть публичным HTTPS URL без ключей')
 const coverage:Bounds[]=value.coverage.map(b=>{
  if(!Array.isArray(b)||b.length!==4||!b.every(Number.isFinite)||b[0]<-90||b[2]>90||b[1]<-180||b[3]>180||b[0]>=b[2]||b[1]>=b[3])throw err('INVALID','Некорректная область импорта OSM')
  return [b[0],b[1],b[2],b[3]]
 })
 if(!osmBounds(centre).every(([s,w,n,e])=>coverage.some(([a,b,c,d])=>a<=s&&b<=w&&c>=n&&d>=e)))throw err('INVALID','Вырезка OSM не покрывает весь запрошенный район с полями')
 return {sourceUrl:source.href,sourceSha256:value.sourceSha256,format:value.format as OsmImportReceipt['format'],coverage}
}
function snapshot(raw:Buffer,centre:Location,cached:boolean,parsed=parseOverpass(raw)):OsmSnapshot{
 const digest=sha(raw)
 return {layer:extractLayer(parsed.all,centre),digest,date:parsed.date,source:parsed.testFixture?'fixture':'openstreetmap',attribution:parsed.testFixture?'Тестовые искусственные данные, не OSM':osmAttribution,license:parsed.testFixture?'TEST_ONLY':osmLicense,licenseUrl:parsed.testFixture?'':osmCopyright,cached,elements:parsed.elements,...(parsed.testFixture?{testFixture:true as const}:{})}
}
async function readCache(file:string,centre:Location):Promise<OsmSnapshot|undefined>{
 let handle;try{handle=await open(file,'r')}catch(e){if(codeOf(e)==='ENOENT')return;throw err('CACHE','Невозможно открыть локальный OSM-кэш')}
 try{
  const st=await handle.stat();if(!st.isFile()||st.size>rawLimit+headLimit||st.size<2)throw err('CACHE','Повреждён локальный OSM snapshot')
  const bytes=Buffer.alloc(st.size);let got=0
  while(got<bytes.length){const read=await handle.read(bytes,got,bytes.length-got,got);if(!read.bytesRead)break;got+=read.bytesRead}
  if(got!==bytes.length)throw err('CACHE','Неполный локальный OSM snapshot')
  const divider=bytes.indexOf(10);if(divider<1||divider>=headLimit)throw err('CACHE','Неизвестный формат OSM snapshot')
  let h:unknown;try{h=JSON.parse(bytes.subarray(0,divider).toString('utf8'))}catch{throw err('CACHE','Повреждён заголовок OSM snapshot')}
  const raw=bytes.subarray(divider+1)
  if(!record(h)||h.version!==queryVersion||!record(h.centre)||h.centre.lat!==centre.lat||h.centre.lon!==centre.lon||h.bytes!==raw.length||h.digest!==sha(raw))throw err('CACHE','Не совпадает контрольная сумма или источник OSM snapshot')
  const parsed=parseOverpass(raw);if(parsed.date!==h.date||h.attribution!==(parsed.testFixture?'Тестовые искусственные данные, не OSM':osmAttribution)||h.license!==(parsed.testFixture?'TEST_ONLY':osmLicense))throw err('CACHE','Не совпадает дата или лицензия OSM snapshot')
  const result=snapshot(raw,centre,true,parsed)
  if(h.imported!==undefined){if(parsed.testFixture)throw err('CACHE','Тестовый снимок не является импортом');result.imported=checkedImport(h.imported,centre)}
  return result
 }catch(e){if(e instanceof OsmProviderError)throw e;throw err('CACHE','Не удалось прочитать локальный OSM snapshot')}finally{await handle.close()}
}
function adminLimit(value:string|undefined,fallback:number,min:number,max:number){if(value===undefined)return fallback;const n=Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)throw err('CACHE','Неверный лимит OSM-кэша сервера');return n}
async function budget(dir:string){
 const maxBytes=adminLimit(process.env.ROTLINE_OSM_CACHE_MB,defaultCacheBytes/(1024*1024),Math.ceil(2*(rawLimit+headLimit)/(1024*1024)),16384)*1024*1024
 const maxFiles=adminLimit(process.env.ROTLINE_OSM_CACHE_FILES,defaultCacheFiles,2,2048)
 try{await mkdir(dir,{recursive:true,mode:0o700});const rows=(await readdir(dir)).filter(x=>/^[a-f0-9]{64}\.osm-snapshot(?:\.tmp-[a-f0-9]+)?$/.test(x))
  if(rows.length+maxActive>maxFiles)throw err('CACHE','Лимит снимков OSM достигнут · требуется дополнительное хранилище')
  let bytes=0;for(const name of rows){try{bytes+=(await stat(join(dir,name))).size}catch(e){if(codeOf(e)!=='ENOENT')throw e}}
  // Reserve headroom for the existing two district loader workers. Published
  // world snapshots never evicted or overwritten; remove no user data.
  if(bytes+maxActive*(rawLimit+headLimit)>maxBytes)throw err('CACHE','OSM-кэш заполнен · требуется дополнительное хранилище')
 }catch(e){if(e instanceof OsmProviderError)throw e;throw err('CACHE','Недоступна папка локального OSM-кэша')}
}
async function download(centre:Location){
 const endpoint=configuredEndpoint(),control=new AbortController(),timer=setTimeout(()=>control.abort(),timeoutMs);timer.unref?.()
 try{
  const request=()=>fetch(endpoint,{method:'POST',redirect:'error',signal:control.signal,headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8','Accept':'application/json','User-Agent':'Rotline-OSM/1.0 (https://github.com/Aledroc/Rotline; OpenStreetMap attribution)'},body:new URLSearchParams({data:osmQuery(centre)})})
  let response=await request()
  // One transient gateway retry shares the original deadline. Do not retry
  // rate limits, explicit denials or a provider's Retry-After instruction.
  if([502,503,504].includes(response.status)&&!response.headers.has('retry-after')){
   await response.body?.cancel()
   await new Promise(resolve=>setTimeout(resolve,1500))
   response=await request()
  }
  if(!response.ok){await response.body?.cancel();throw err('HTTP','Провайдер OSM отказал (HTTP '+response.status+')',response.status)}
  const declared=Number(response.headers.get('content-length')??0);if(declared>rawLimit){await response.body?.cancel();throw err('LIMIT','Ответ OSM превышает 24 МиБ')}
  const reader=response.body?.getReader();if(!reader)throw err('INVALID','Пустой ответ провайдера OSM')
  const parts:Buffer[]=[];let bytes=0
  try{while(true){const r=await reader.read();if(r.done)break;bytes+=r.value.byteLength;if(bytes>rawLimit){await reader.cancel();throw err('LIMIT','Ответ OSM превышает 24 МиБ')}parts.push(Buffer.from(r.value))}}finally{reader.releaseLock()}
  return Buffer.concat(parts,bytes)
 }catch(e){if(e instanceof OsmProviderError)throw e;if(control.signal.aborted)throw err('TIMEOUT','Провайдер OSM не ответил за 25 секунд');throw err('HTTP','Не удалось соединиться с настроенным провайдером OSM')}finally{clearTimeout(timer)}
}
async function publish(file:string,centre:Location,raw:Buffer,parsed:Parsed,imported?:OsmImportReceipt){
 const tmp=file+'.tmp-'+randomBytes(12).toString('hex'),header:CacheHead={version:queryVersion,centre,digest:sha(raw),date:parsed.date,bytes:raw.length,attribution:parsed.testFixture?'Тестовые искусственные данные, не OSM':osmAttribution,license:parsed.testFixture?'TEST_ONLY':osmLicense,...(imported?{imported}:{})}
 try{
  const h=await open(tmp,'wx',0o600);try{await h.writeFile(JSON.stringify(header)+'\n');await h.writeFile(raw);await h.sync()}finally{await h.close()}
  try{await link(tmp,file)}catch(e){if(codeOf(e)==='EEXIST')return false;throw e}
  // Atomic create-if-absent in same directory; never replace a pinned world.
  // Best effort directory durability (directory sync not supported on Windows).
  try{const d=await open(dirname(file),'r');try{await d.sync()}finally{await d.close()}}catch(e){if(!['EISDIR','EPERM','ENOTSUP','EINVAL'].includes(codeOf(e)))throw e}
  return true
 }catch{throw err('CACHE','Не удалось безопасно закрепить OSM snapshot')}finally{try{await unlink(tmp)}catch{}}
}
const pending=new Map<string,Promise<OsmSnapshot>>()
/** Reuse immutable raw bytes even with provider disabled/offline. Operator
 * config only; neither URL nor cache path may originate from a player. */
export function loadOsmLayer(centre:Location,localOnly=false):Promise<OsmSnapshot>{
 try{centre=normalize(centre)}catch(e){return Promise.reject(e)}
 const file=osmSnapshotFile(centre),dir=dirname(file),old=pending.get(file)
 if(old)return old;if(pending.size>=maxActive)return Promise.reject(err('BUSY','Подготовка других OSM-районов · повторите позже'))
 const task=(async()=>{const hit=await readCache(file,centre);if(hit)return hit
  // A pinned world always wins. Explicit custom providers retain their own data.
  if(bundledOsmCentre(centre)){
   const packed=await readFile(new URL('../geo/krasnodar.json.gz',import.meta.url))
   if(sha(packed)!=='dcdb7b29c8017f914b3c952163613b910b0ac81cfc535a184885dedc87ea8595')throw err('INVALID','Повреждён снимок Краснодара')
   return snapshot(gunzipSync(packed,{maxOutputLength:rawLimit}),centre,false)
  }
  if(localOnly)throw err('CACHE','Закреплённый снимок OSM больше не доступен. Повторите выбор района.')
  configuredEndpoint();await budget(dir);const raw=await download(centre),parsed=parseOverpass(raw)
  if(parsed.testFixture&&!loopback(configuredEndpoint()))throw err('INVALID','Тестовые данные допустимы только из локального mock-провайдера')
  // Validate conversion before committing the raw snapshot. If another worker
  // wins the atomic publish, serve its pinned bytes, not different geometry.
  const result=snapshot(raw,centre,false,parsed)
  if(await publish(file,centre,raw,parsed))return result
  const pinned=await readCache(file,centre);if(!pinned)throw err('CACHE','Не найден закреплённый OSM snapshot');return pinned
 })().finally(()=>pending.delete(file))
 pending.set(file,task);return task
}

/** Administrator-only CLI ingestion. A licensed extract has the same raw OSM
 * validation and immutable cache as live Overpass. No request URL/path is
 * accepted from a player, and import never falls back to network. */
export async function pinImportedOsm(centre:Location,raw:Buffer,receipt:OsmImportReceipt,date:string){
 centre=normalize(centre)
 const imported=checkedImport(receipt,centre),parsed=parseOverpass(raw)
 if(parsed.testFixture)throw err('INVALID','Искусственный тестовый снимок нельзя импортировать')
 if(!Number.isFinite(Date.parse(date))||new Date(Date.parse(date)).toISOString()!==parsed.date)throw err('INVALID','Дата манифеста и источника не совпадает')
 const file=osmSnapshotFile(centre),dir=dirname(file)
 const pinned=await readCache(file,centre)
 if(pinned){if(pinned.digest!==sha(raw))throw err('CACHE','У района уже закреплён другой снимок; не заменяем сохранённый мир');return pinned}
 // The existing bundled city has an immutable source even without a cache.
 if(centre.lat===45.04&&centre.lon===38.98){
  const packed=await readFile(new URL('../geo/krasnodar.json.gz',import.meta.url))
  if(sha(gunzipSync(packed,{maxOutputLength:rawLimit}))!==sha(raw))throw err('CACHE','Встроенный Краснодар уже связан с исходной геометрией')
 }
 const result=snapshot(raw,centre,false,parsed);result.imported=imported
 await budget(dir)
 if(await publish(file,centre,raw,parsed,imported))return result
 const winner=await readCache(file,centre)
 if(!winner||winner.digest!==result.digest)throw err('CACHE','Другой снимок уже закреплён; не заменяем его')
 return winner
}
/** Convert the existing complete-node PBF parser output, never raster tiles.
 * Only tags consumed by the game and complete topology are serialized. */
export function serializeOsmExtract(all:All,date:string){
 if(!Number.isFinite(Date.parse(date))||all.nodes.size+all.ways.size+all.relations.length>elementLimit)throw err('LIMIT','Слишком большая или недатированная вырезка; сначала обрежьте Osmium')
 const elements=[
  ...Array.from(all.nodes.values(),n=>({type:'node',id:n.id,lat:n.lat,lon:n.lon,tags:tags(n.tags)})),
  ...Array.from(all.ways.values(),w=>({type:'way',id:w.id,nodes:w.refs,tags:tags(w.tags)})),
  ...all.relations.map(r=>({type:'relation',id:r.id,members:r.members.map(m=>({type:m.type,ref:m.id,role:m.role})),tags:tags(r.tags)}))
 ]
 const raw=Buffer.from(JSON.stringify({version:0.6,generator:'Rotline operator OSM PBF import',osm3s:{timestamp_osm_base:new Date(Date.parse(date)).toISOString(),copyright:osmAttribution},elements}))
 parseOverpass(raw) // closure, bounds and limits
 return raw
}
