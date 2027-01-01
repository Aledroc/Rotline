/** On-demand OpenStreetMap data. The default or explicitly configured
 * operator's Overpass endpoint or explicit OpenFreeMap area download. No requests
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
import {osmCacheVersion as queryVersion,defaultOsmEndpoint as defaultEndpoint,osmSnapshotFile,bundleAt,bundledOsmCentre} from './osm-cache-path.ts'

export const osmAttribution='© OpenStreetMap contributors',osmLicense='ODbL-1.0',osmCopyright='https://www.openstreetmap.org/copyright'
const margin=48,rawLimit=24*1024*1024,headLimit=4096,elementLimit=250000,refLimit=1500000,downloadMs=57000,transferLimit=2*rawLimit,maxPosts=7,maxSplitDepth=2
const maxActive=2,defaultCacheBytes=512*1024*1024,defaultCacheFiles=64
export type OsmErrorCode='NOT_CONFIGURED'|'BUSY'|'HTTP'|'TIMEOUT'|'LIMIT'|'INVALID'|'CACHE'
export class OsmProviderError extends Error{
 code:OsmErrorCode;status?:number
 constructor(code:OsmErrorCode,message:string,status?:number){super(message);this.name='OsmProviderError';this.code=code;this.status=status}
}
export type OsmSnapshot={vector?:boolean,layer:Layer,digest:string,date:string,source:'openstreetmap'|'fixture',attribution:string,license:string,licenseUrl:string,cached:boolean,elements:number,testFixture?:true,imported?:OsmImportReceipt,partition?:OsmPartitionReceipt}
type Bounds=[south:number,west:number,north:number,east:number]
type All={nodes:Map<number,Node>,ways:Map<number,Way>,relations:Relation[]}
type Parsed={vector?:boolean,all:All,date:string,elements:number,testFixture:boolean,partition?:unknown}
export type OsmPartitionReceipt={sourceUrl:string,earliest:string,latest:string,tiles:{bounds:Bounds,date:string,sha256:string,elements:number}[]}
// An internal permission to reduce the same query, never to change providers.
class SplitOsmError extends OsmProviderError{}
export type OsmImportReceipt={sourceUrl:string,sourceSha256:string,format:'overpass-json'|'osm-pbf',coverage:Bounds[]}
type SourceRef={kind:'coverage'}|{kind:'snapshot',centre:Location}
type CacheHead={version:string,centre:Location,digest:string,date:string,bytes:number,attribution:string,license:string,imported?:OsmImportReceipt,sourceRef?:SourceRef}
type SourceBytes={head:CacheHead,raw:Buffer,parsed:Parsed,imported?:OsmImportReceipt}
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
export function osmQuery(centre:Location){return queryBounds(osmBounds(centre),15,134217728)}
function queryBounds(boxes:Bounds[],seconds:number,maxsize:number){
 const rows:string[]=[]
 for(const bounds of boxes){
  const box='('+bounds.map(x=>x.toFixed(7)).join(',')+')'
  for(const key of ['highway',...new Set(areaKeys)])rows.push('way["'+key+'"]'+box+';')
  for(const key of ['entrance',...functionKeys])rows.push('node["'+key+'"]'+box+';')
  rows.push('relation["type"="building"]'+box+';')
  for(const key of new Set(areaKeys))rows.push('relation["type"="multipolygon"]["'+key+'"]'+box+';')
 }
 return '[out:json][timeout:'+seconds+'][maxsize:'+maxsize+'];\n(\n'+rows.join('\n')+'\n);\n(._;>>;);\nout body qt;'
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
export function parseOverpass(raw:string|Uint8Array):Parsed{return parsePayload(decodeOverpass(raw))}
function decodeOverpass(raw:string|Uint8Array):unknown{
 const bytes=typeof raw==='string'?Buffer.byteLength(raw):raw.byteLength
 if(bytes>rawLimit)throw err('LIMIT','Ответ OSM превышает 24 МиБ')
 let value:unknown;try{value=JSON.parse(typeof raw==='string'?raw:Buffer.from(raw).toString('utf8'))}catch{throw err('INVALID','Провайдер OSM вернул неверный JSON')}
 return value
}
function parsePayload(value:unknown):Parsed{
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
 return {vector:value.generator==='OpenFreeMap',all:{nodes,ways,relations:[...relations.values()]},date,elements:nodes.size+ways.size+relations.size,testFixture,partition:value.rotline_partition}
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
function importReceipt(value:unknown):OsmImportReceipt{
 if(!record(value)||typeof value.sourceUrl!=='string'||value.sourceUrl.length>512||typeof value.sourceSha256!=='string'||!(/^[a-f0-9]{64}$/).test(value.sourceSha256)||!['overpass-json','osm-pbf'].includes(String(value.format))||!Array.isArray(value.coverage)||value.coverage.length<1||value.coverage.length>16)throw err('INVALID','Неверный манифест импорта OSM')
 let source:URL;try{source=new URL(value.sourceUrl)}catch{throw err('INVALID','Неверный источник импорта OSM')}
 if(source.protocol!=='https:'||source.username||source.password||source.search||source.hash)throw err('INVALID','Источник импорта должен быть публичным HTTPS URL без ключей')
 const coverage:Bounds[]=value.coverage.map(b=>{
  if(!Array.isArray(b)||b.length!==4||!b.every(Number.isFinite)||b[0]<-90||b[2]>90||b[1]<-180||b[3]>180||b[0]>=b[2]||b[1]>=b[3])throw err('INVALID','Некорректная область импорта OSM')
  return [b[0],b[1],b[2],b[3]]
 })
 return {sourceUrl:source.href,sourceSha256:value.sourceSha256,format:value.format as OsmImportReceipt['format'],coverage}
}
function checkedImport(value:unknown,centre:Location):OsmImportReceipt{
 const receipt=importReceipt(value)
 if(!osmCovered(centre,receipt.coverage))throw err('INVALID','Вырезка OSM не покрывает весь запрошенный район с полями')
 return receipt
}
/** Conservatively require each entire target bbox inside a declared source
 * rectangle. A distant member node is not evidence of wider coverage. */
export function osmCovered(centre:Location,coverage:readonly Bounds[]){
 return coversBounds(osmBounds(centre),coverage)
}
const coversBounds=(targets:readonly Bounds[],coverage:readonly Bounds[])=>targets.every(([s,w,n,e])=>coverage.some(([a,b,c,d])=>a<=s&&b<=w&&c>=n&&d>=e))
/** All planned query rectangles must form the original exact, non-overlapping
 * union in integer 1e-7-degree units. This also handles the two date-line boxes. */
const units=(x:number)=>BigInt(Math.round(x*1e7))
const area=([s,w,n,e]:Bounds)=>(units(n)-units(s))*(units(e)-units(w))
const contains=([s,w,n,e]:Bounds,[a,b,c,d]:Bounds)=>a>=s&&b>=w&&c<=n&&d<=e
function splitBox(boxes:Bounds[]):Bounds[][]{
 if(boxes.length===2)return boxes.map(b=>[b])
 const [s,w,n,e]=boxes[0],lat=(s+n)/2,lon=(w+e)/2,splitLon=(e-w)*Math.cos(lat*Math.PI/180)>=n-s
 const mid=Math.round((splitLon?lon:lat)*1e7)/1e7
 if(splitLon&&mid>w&&mid<e)return [[[s,w,n,mid]],[[s,mid,n,e]]]
 if(!splitLon&&mid>s&&mid<n)return [[[s,w,mid,e]],[[mid,w,n,e]]]
 return []
}
function checkedPartition(value:unknown,centre:Location,date:string):OsmPartitionReceipt{
 if(!record(value)||typeof value.sourceUrl!=='string'||value.sourceUrl.length>512||!Array.isArray(value.tiles)||value.tiles.length<2||value.tiles.length>2**maxSplitDepth)throw err('INVALID','Неверный манифест частей OSM')
 let url:URL;try{url=new URL(value.sourceUrl)}catch{throw err('INVALID','Неверный адрес частей OSM')}
 if(!(url.protocol==='https:'||url.protocol==='http:'&&loopback(url))||url.username||url.password||url.search||url.hash||!url.pathname.endsWith('/interpreter'))throw err('INVALID','Недопустимый источник частей OSM')
 const targets=osmBounds(centre),tiles:OsmPartitionReceipt['tiles']=value.tiles.map(t=>{
  if(!record(t)||!Array.isArray(t.bounds)||t.bounds.length!==4||!t.bounds.every(x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x-Math.round(x*1e7)/1e7)<1e-11)||typeof t.date!=='string'||!Number.isFinite(Date.parse(t.date))||typeof t.sha256!=='string'||!(/^[a-f0-9]{64}$/).test(t.sha256)||!Number.isSafeInteger(t.elements)||Number(t.elements)<0||Number(t.elements)>elementLimit)throw err('INVALID','Некорректная часть OSM')
  const b=t.bounds as Bounds
  if(b[0]>=b[2]||b[1]>=b[3]||!targets.some(target=>contains(target,b)))throw err('INVALID','Часть OSM вне запрошенной области')
  return {bounds:b,date:new Date(Date.parse(t.date)).toISOString(),sha256:t.sha256,elements:Number(t.elements)}
 })
 for(let i=0;i<tiles.length;i++)for(let j=0;j<i;j++){
  const a=tiles[i].bounds,b=tiles[j].bounds
  if(Math.max(a[0],b[0])<Math.min(a[2],b[2])&&Math.max(a[1],b[1])<Math.min(a[3],b[3]))throw err('INVALID','Части OSM перекрываются')
 }
 for(const b of targets)if(tiles.filter(t=>contains(b,t.bounds)).reduce((sum,t)=>sum+area(t.bounds),0n)!==area(b))throw err('INVALID','Части OSM не покрывают весь запрошенный район')
 const dates=tiles.map(t=>t.date).sort(),earliest=dates[0],latest=dates.at(-1)!
 if(value.earliest!==earliest||value.latest!==latest||date!==earliest)throw err('INVALID','Дата составного снимка OSM не совпадает')
 return {sourceUrl:url.href,earliest,latest,tiles}
}
function snapshot(raw:Buffer,centre:Location,cached:boolean,parsed=parseOverpass(raw)):OsmSnapshot{
 const digest=sha(raw),partition=parsed.partition===undefined?undefined:checkedPartition(parsed.partition,centre,parsed.date)
 return {vector:parsed.vector,layer:extractLayer(parsed.all,centre),digest,date:parsed.date,source:parsed.testFixture?'fixture':'openstreetmap',attribution:parsed.testFixture?'Тестовые искусственные данные, не OSM':osmAttribution,license:parsed.testFixture?'TEST_ONLY':osmLicense,licenseUrl:parsed.testFixture?'':osmCopyright,cached,elements:parsed.elements,...(parsed.testFixture?{testFixture:true as const}:{}),...(partition?{partition}:{})}
}
const digestValid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const coveragePath=(dir:string,digest:string)=>join(dir,'source-'+digest+'.osm-source')
const snapshotNames=/^[a-f0-9]{64}\.osm-snapshot$/
const sourceNames=/^source-[a-f0-9]{64}\.osm-source$/
function headerOf(bytes:Buffer):{head:unknown,divider:number}{
 const divider=bytes.indexOf(10)
 if(divider<1||divider>=headLimit)throw err('CACHE','Неизвестный формат OSM snapshot')
 try{return {head:JSON.parse(bytes.subarray(0,divider).toString('utf8')),divider}}catch{throw err('CACHE','Повреждён заголовок OSM snapshot')}
}
function headCentre(v:unknown):Location|undefined{
 if(!record(v)||typeof v.lat!=='number'||typeof v.lon!=='number'||!validCentre({lat:v.lat,lon:v.lon}))return
 const q=normalize({lat:v.lat,lon:v.lon});if(q.lat===v.lat&&q.lon===v.lon)return q
}
/** Read and verify a single immutable raw source or a bounded one-hop
 * reference. A reference never accepts a path or follows another reference.
 * Broken source/metadata fails closed even when a provider is configured. */
async function readSourceBytes(file:string,centre:Location,allowRef=true):Promise<SourceBytes|undefined>{
 let handle;try{handle=await open(file,'r')}catch(e){if(codeOf(e)==='ENOENT')return;throw err('CACHE','Невозможно открыть локальный OSM-кэш')}
 try{
  const st=await handle.stat();if(!st.isFile()||st.size>rawLimit+headLimit||st.size<2)throw err('CACHE','Повреждён локальный OSM snapshot')
  const bytes=Buffer.alloc(st.size);let got=0
  while(got<bytes.length){const read=await handle.read(bytes,got,bytes.length-got,got);if(!read.bytesRead)break;got+=read.bytesRead}
  if(got!==bytes.length)throw err('CACHE','Неполный локальный OSM snapshot')
  const {head:h,divider}=headerOf(bytes),raw=bytes.subarray(divider+1)
  if(!record(h)||h.version!==queryVersion||!record(h.centre)||h.centre.lat!==centre.lat||h.centre.lon!==centre.lon||!digestValid(h.digest)||!Number.isSafeInteger(h.bytes)||Number(h.bytes)<1||Number(h.bytes)>rawLimit)throw err('CACHE','Не совпадает контрольная сумма или источник OSM snapshot')
  if(h.sourceRef!==undefined){
   if(!allowRef||raw.length!==0||!record(h.sourceRef)||!h.imported||h.attribution!==osmAttribution||h.license!==osmLicense)throw err('CACHE','Некорректная ссылка на OSM-выгрузку')
   const dir=dirname(file),ref=h.sourceRef,sourceFile=ref.kind==='coverage'?coveragePath(dir,h.digest):ref.kind==='snapshot'&&headCentre(ref.centre)?osmSnapshotFile(headCentre(ref.centre)!):undefined
   if(!sourceFile||sourceFile===file||dirname(sourceFile)!==dir)throw err('CACHE','Недопустимая ссылка на OSM-выгрузку')
   // The coverage package's registered origin is read from its header; the
   // full source is still verified independently, never trusted by filename.
   const origin=ref.kind==='snapshot'?headCentre(ref.centre):await peekCentre(sourceFile)
   if(!origin)throw err('CACHE','Исходная OSM-выгрузка отсутствует или повреждена')
   const source=await readSourceBytes(sourceFile,origin,false)
   if(!source?.imported||source.head.digest!==h.digest||source.head.date!==h.date||source.raw.length!==h.bytes||source.parsed.testFixture)throw err('CACHE','Исходная OSM-выгрузка отсутствует или изменилась')
   const imported=checkedImport(source.imported,centre),declared=checkedImport(h.imported,centre)
   if(!same(imported,declared))throw err('CACHE','Не совпадает исходная область OSM-выгрузки')
   return {head:h as unknown as CacheHead,raw:source.raw,parsed:source.parsed,imported}
  }
  if(h.bytes!==raw.length||h.digest!==sha(raw))throw err('CACHE','Не совпадает контрольная сумма или источник OSM snapshot')
  const parsed=parseOverpass(raw);if(parsed.date!==h.date||h.attribution!==(parsed.testFixture?'Тестовые искусственные данные, не OSM':osmAttribution)||h.license!==(parsed.testFixture?'TEST_ONLY':osmLicense))throw err('CACHE','Не совпадает дата или лицензия OSM snapshot')
  let imported:OsmImportReceipt|undefined
  if(h.imported!==undefined){if(parsed.testFixture)throw err('CACHE','Тестовый снимок не является импортом');imported=checkedImport(h.imported,centre)}
  return {head:h as unknown as CacheHead,raw,parsed,imported}
 }catch(e){if(e instanceof OsmProviderError)throw e;throw err('CACHE','Не удалось прочитать локальный OSM snapshot')}finally{await handle.close()}
}
async function peekHeader(file:string):Promise<unknown>{
 let handle;try{
  handle=await open(file,'r');const bytes=Buffer.alloc(headLimit);let got=0
  while(got<bytes.length){const r=await handle.read(bytes,got,bytes.length-got,got);if(!r.bytesRead)break;got+=r.bytesRead;if(bytes.subarray(0,got).includes(10))break}
  return headerOf(bytes.subarray(0,got)).head
 }
 catch(e){if(codeOf(e)==='ENOENT')return;throw e}finally{await handle?.close()}
}
async function peekCentre(file:string){const h=await peekHeader(file);return record(h)?headCentre(h.centre):undefined}
async function readCache(file:string,centre:Location):Promise<OsmSnapshot|undefined>{
 const source=await readSourceBytes(file,centre);if(!source)return
 const result=snapshot(source.raw,centre,true,source.parsed)
 if(source.imported)result.imported=source.imported
 return result
}
/** Worker-only tiny-header scan before using an external provider. Choose
 * newest declared complete operator source, deterministically on ties; verify
 * actual raw checksum, import date and all topology once selected. Existing
 * pinned district always wins, and partial coverage never qualifies. */
async function coveringSource(dir:string,centre:Location){
 let rows:string[];try{rows=(await readdir(dir)).filter(n=>snapshotNames.test(n)||sourceNames.test(n))}catch(e){if(codeOf(e)==='ENOENT')return;throw err('CACHE','Недоступна папка локального OSM-кэша')}
 if(rows.length>adminLimit(process.env.ROTLINE_OSM_CACHE_FILES,defaultCacheFiles,2,2048))throw err('CACHE','Лимит снимков OSM достигнут · требуется дополнительное хранилище')
 const candidates:{name:string,digest:string,date:string,origin:Location,ref:SourceRef}[]=[]
 let targets:Bounds[]|undefined
 for(const name of rows.sort()){
  const regional=sourceNames.test(name)
  let h:unknown;try{h=await peekHeader(join(dir,name))}catch{if(regional)throw err('CACHE','Повреждён заголовок зарегистрированной OSM-выгрузки');continue}
  if(!record(h)||!h.imported||h.sourceRef!==undefined){if(regional)throw err('CACHE','Отсутствует исходный манифест OSM-выгрузки');continue}
  const origin=headCentre(h.centre);if(!origin){if(regional)throw err('CACHE','Неверный центр OSM-выгрузки');continue}
  let receipt:OsmImportReceipt;try{receipt=importReceipt(h.imported)}catch(e){if(regional)throw e;continue}
  targets??=osmBounds(centre)
  if(!coversBounds(targets,receipt.coverage))continue
  if(!osmCovered(origin,receipt.coverage))throw err('CACHE','Неверное покрытие исходной OSM-выгрузки')
  if(h.version!==queryVersion||!digestValid(h.digest)||typeof h.date!=='string'||!Number.isFinite(Date.parse(h.date)))throw err('CACHE','Повреждён источник подходящей OSM-выгрузки')
  const ref:SourceRef=sourceNames.test(name)?{kind:'coverage'}:{kind:'snapshot',centre:origin}
  const expected=ref.kind==='coverage'?coveragePath(dir,h.digest):osmSnapshotFile(origin)
  if(expected!==join(dir,name))throw err('CACHE','Неверное имя подходящей OSM-выгрузки')
  candidates.push({name,digest:h.digest,date:h.date,origin,ref})
 }
 candidates.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)||a.name.localeCompare(b.name))
 const selected=candidates[0];if(!selected)return
 const source=await readSourceBytes(join(dir,selected.name),selected.origin,false)
 if(!source?.imported||source.head.digest!==selected.digest||source.head.date!==selected.date)throw err('CACHE','Подходящая OSM-выгрузка исчезла или изменилась')
 return {...source,imported:checkedImport(source.imported,centre),ref:selected.ref}
}
function adminLimit(value:string|undefined,fallback:number,min:number,max:number){if(value===undefined)return fallback;const n=Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)throw err('CACHE','Неверный лимит OSM-кэша сервера');return n}
async function cacheUsage(dir:string){
 const maxBytes=adminLimit(process.env.ROTLINE_OSM_CACHE_MB,defaultCacheBytes/(1024*1024),Math.ceil(2*(rawLimit+headLimit)/(1024*1024)),16384)*1024*1024
 const maxFiles=adminLimit(process.env.ROTLINE_OSM_CACHE_FILES,defaultCacheFiles,2,2048)
 try{
  let rows:string[];try{rows=(await readdir(dir)).filter(x=>/^(?:[a-f0-9]{64}\.osm-snapshot|source-[a-f0-9]{64}\.osm-source)(?:\.tmp-[a-f0-9]+)?$/.test(x))}catch(e){if(codeOf(e)==='ENOENT')rows=[];else throw e}
  let bytes=0;for(const name of rows){try{bytes+=(await stat(join(dir,name))).size}catch(e){if(codeOf(e)!=='ENOENT')throw e}}
  return {files:rows.length,maxFiles,bytes,maxBytes,regionalSources:rows.filter(n=>sourceNames.test(n)).length}
 }catch(e){if(e instanceof OsmProviderError)throw e;throw err('CACHE','Недоступна папка локального OSM-кэша')}
}
async function budget(dir:string){
 await mkdir(dir,{recursive:true,mode:0o700}).catch(()=>{throw err('CACHE','Недоступна папка локального OSM-кэша')})
 const {files,maxFiles,bytes,maxBytes}=await cacheUsage(dir)
 if(files+maxActive>maxFiles)throw err('CACHE','Лимит снимков OSM достигнут · требуется дополнительное хранилище')
 // Never evict or overwrite sources, including reference-backed worlds.
 if(bytes+maxActive*(rawLimit+headLimit)>maxBytes)throw err('CACHE','OSM-кэш заполнен · требуется дополнительное хранилище')
}
/** Local operator diagnostics, not a remote probe and never returns paths,
 * endpoint URLs or credentials. Verify the exact installed data if present. */
export async function osmSourceStatus(v:Location){
 const centre=normalize(v),file=osmSnapshotFile(centre),dir=dirname(file)
 let provider:'configured'|'off'|'invalid'='configured'
 try{configuredEndpoint()}catch{provider=process.env.ROTLINE_OSM_ENDPOINT?.trim()==='off'?'off':'invalid'}
 const usage=await cacheUsage(dir)
 try{
  const pinned=await readSourceBytes(file,centre)
  if(pinned)return {centre,provider,source:pinned.head.sourceRef?'pinned-coverage':'pinned',date:pinned.parsed.date,cache:usage}
  if(bundledOsmCentre(centre))return {centre,provider,source:'bundled',cache:usage}
  const covering=await coveringSource(dir,centre)
  if(covering)return {centre,provider,source:'covered-operator-import',date:covering.parsed.date,cache:usage}
  return {centre,provider,source:'not-installed',cache:usage,message:'Нужен работающий разрешённый провайдер или ODbL-выгрузка, покрывающая весь район.'}
 }catch(e){return {centre,provider,source:'invalid',cache:usage,code:e instanceof OsmProviderError?e.code:'CACHE',message:e instanceof Error?e.message:'Невозможно проверить OSM-кэш'}}
}
/** Keep the successful single response byte-for-byte; only a genuine
 * resource/timeout failure permits smaller requests to the SAME endpoint.
 * One sequential worker, bounded transfer, deadline and request count. */
async function download(centre:Location):Promise<{raw:Buffer,parsed:Parsed}>{
 const endpoint=configuredEndpoint(),deadline=performance.now()+downloadMs
 let posts=0,totalBytes=0,gatewayRetried=false
 const left=()=>deadline-performance.now(),timeout=()=>err('TIMEOUT','Не удалось получить весь район OSM за 57 секунд. Попробуйте позже.')
 async function request(boxes:Bounds[],depth:number){
  // Initial / half / quarter reservations shrink alongside the bbox. Keep
  // HTTP wait slightly longer than declared server execution time.
  const budget=Math.floor(Math.min(left(),[18000,12000,8000][depth]))
  if(posts>=maxPosts)throw err('LIMIT','Не удалось получить весь район OSM в пределах 7 запросов. Попробуйте позже.')
  if(budget<2500)throw timeout()
  const seconds=Math.min([15,9,5][depth],Math.max(1,Math.floor((budget-2000)/1000))),maxsize=134217728/2**depth
  const control=new AbortController(),timer=setTimeout(()=>control.abort(),budget);timer.unref?.()
  let retryAfter=false
  try{
   const send=()=>{
    if(posts>=maxPosts)throw err('LIMIT','Не удалось получить весь район OSM в пределах 7 запросов. Попробуйте позже.')
    if(left()<1||control.signal.aborted)throw timeout()
    posts++
    return fetch(endpoint,{method:'POST',redirect:'error',signal:control.signal,headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8','Accept':'application/json','User-Agent':'Rotline-OSM/1.0 (https://github.com/Aledroc/Rotline; OpenStreetMap attribution)'},body:new URLSearchParams({data:queryBounds(boxes,seconds,maxsize)})})
   }
   let response=await send()
   // Preserve the single transient 502/503 retry, but neither a 504 full-area
   // repeat nor any Retry-After, denial or quota retry. Same initial deadline.
   if([502,503].includes(response.status)&&!response.headers.has('retry-after')&&!gatewayRetried&&posts<maxPosts){
    gatewayRetried=true;await response.body?.cancel();await new Promise(resolve=>setTimeout(resolve,1000));response=await send()
   }
   retryAfter=response.headers.has('retry-after')
   if(!response.ok){await response.body?.cancel();const message='Провайдер OSM отказал (HTTP '+response.status+')';if(response.status===504&&!retryAfter)throw new SplitOsmError('HTTP',message,response.status);throw err('HTTP',message,response.status)}
   const declared=Number(response.headers.get('content-length')??0);if(declared>rawLimit||totalBytes+declared>transferLimit){await response.body?.cancel();throw err('LIMIT','Ответ OSM превышает допустимый объём')}
   const reader=response.body?.getReader();if(!reader)throw err('INVALID','Пустой ответ провайдера OSM')
   const parts:Buffer[]=[];let bytes=0
   try{while(true){const r=await reader.read();if(r.done)break;bytes+=r.value.byteLength;totalBytes+=r.value.byteLength;if(bytes>rawLimit||totalBytes>transferLimit){await reader.cancel();throw err('LIMIT','Ответ OSM превышает допустимый объём')}parts.push(Buffer.from(r.value))}}finally{reader.releaseLock()}
   const raw=Buffer.concat(parts,bytes),value=decodeOverpass(raw)
   // Overpass can return HTTP200 plus a partial JSON runtime timeout.
   // Discard the whole partial payload; only the specific timeout may split.
   if(record(value)&&typeof value.remark==='string'&&/\bruntime error:\s*query timed out\b/i.test(value.remark)&&!retryAfter)throw new SplitOsmError('TIMEOUT','Провайдер OSM прервал слишком долгий запрос')
   const parsed=parsePayload(value)
   if(parsed.partition!==undefined)throw err('INVALID','Провайдер вернул вложенный составной снимок OSM')
   if(parsed.testFixture&&!loopback(endpoint))throw err('INVALID','Тестовые данные допустимы только из локального mock-провайдера')
   return {raw,value,parsed}
  }catch(e){if(e instanceof OsmProviderError)throw e;if(control.signal.aborted){if(retryAfter||left()<2500)throw timeout();throw new SplitOsmError('TIMEOUT','Провайдер OSM не успел завершить запрос')}throw err('HTTP','Не удалось соединиться с настроенным провайдером OSM')}finally{clearTimeout(timer)}
 }
 const original=osmBounds(centre)
 try{const full=await request(original,0);return {raw:full.raw,parsed:full.parsed}}catch(e){if(!(e instanceof SplitOsmError))throw e}
 const elements=new Map<string,Record<string,unknown>>(),tiles:OsmPartitionReceipt['tiles']=[]
 let fixture:boolean|undefined,refs=0
 async function collect(boxes:Bounds[],depth:number):Promise<void>{
  let page:Awaited<ReturnType<typeof request>>
  try{page=await request(boxes,depth)}catch(e){
   if(!(e instanceof SplitOsmError)||depth>=maxSplitDepth)throw e
   const children=splitBox(boxes);if(children.length!==2)throw e
   for(const child of children){if(left()<2500)throw timeout();await collect(child,depth+1)}return
  }
  if(fixture!==undefined&&fixture!==page.parsed.testFixture)throw err('INVALID','Нельзя смешивать тестовую и реальную геометрию OSM')
  fixture=page.parsed.testFixture
  if(boxes.length!==1||!record(page.value)||!Array.isArray(page.value.elements))throw err('INVALID','Некорректная часть OSM')
  tiles.push({bounds:boxes[0],date:page.parsed.date,sha256:sha(page.raw),elements:page.parsed.elements})
  // Existing parser has already proved reference closure within each leaf.
  // Preserve all supplied tags, not only game tags; duplicates must be fully
  // equal (key order ignored, way/member order and coordinates exact).
  for(const item of page.value.elements){
   if(!record(item))throw err('INVALID','Некорректный элемент части OSM')
   if(item.tags!==undefined&&(!record(item.tags)||!Object.values(item.tags).every(v=>typeof v==='string')))throw err('INVALID','Некорректные теги части OSM')
   const orderedTags=Object.fromEntries(Object.entries(record(item.tags)?item.tags:{}).sort(([a],[b])=>a<b?-1:a>b?1:0))
   const value:Record<string,unknown>={type:item.type,id:item.id,...(item.type==='node'?{lat:item.lat,lon:item.lon}:item.type==='way'?{nodes:item.nodes}:{members:(item.members as Record<string,unknown>[]).map(m=>({type:m.type,ref:m.ref,role:m.role}))}),tags:orderedTags}
   const key=String(item.type)+':'+String(item.id),old=elements.get(key)
   if(old){if(!same(old,value))throw err('INVALID','Противоречивые данные OSM в соседних частях района');continue}
   elements.set(key,value);refs+=item.type==='way'?(item.nodes as unknown[]).length:item.type==='relation'?(item.members as unknown[]).length:0
   if(elements.size>elementLimit||refs>refLimit)throw err('LIMIT','Слишком много объектов или ссылок OSM в районе')
  }
 }
 const children=splitBox(original);if(children.length!==2)throw err('TIMEOUT','Не удалось разделить запрошенный район OSM')
 for(const child of children){if(left()<2500)throw timeout();await collect(child,1)}
 const dates=tiles.map(t=>t.date).sort(),earliest=dates[0],latest=dates.at(-1)!,partition:OsmPartitionReceipt={sourceUrl:endpoint.href,earliest,latest,tiles}
 checkedPartition(partition,centre,earliest)
 // Canonical source order independent of the order in each Overpass response;
 // all leaf hashes, bounds and dates are covered by the pinned merged hash.
 const order:Record<string,number>={node:0,way:1,relation:2},merged=[...elements.values()].sort((a,b)=>order[String(a.type)]-order[String(b.type)]||Number(a.id)-Number(b.id))
 const raw=Buffer.from(JSON.stringify({version:0.6,generator:fixture?'ROTLINE_TEST_FIXTURE':'Rotline partitioned Overpass',osm3s:{timestamp_osm_base:earliest,copyright:fixture?'ARTIFICIAL OSM-format test data; NOT authentic geography':osmAttribution},rotline_partition:partition,elements:merged}))
 const parsed=parseOverpass(raw) // enforce global size, element, ref and closure limits
 if(left()<1)throw timeout()
 return {raw,parsed}
}
async function publish(file:string,centre:Location,raw:Buffer,parsed:Parsed,imported?:OsmImportReceipt,sourceRef?:SourceRef){
 const tmp=file+'.tmp-'+randomBytes(12).toString('hex'),header:CacheHead={version:queryVersion,centre,digest:sha(raw),date:parsed.date,bytes:raw.length,attribution:parsed.testFixture?'Тестовые искусственные данные, не OSM':osmAttribution,license:parsed.testFixture?'TEST_ONLY':osmLicense,...(imported?{imported}:{}),...(sourceRef?{sourceRef}:{})}
 try{
  const h=await open(tmp,'wx',0o600);try{await h.writeFile(JSON.stringify(header)+'\n');if(!sourceRef)await h.writeFile(raw);await h.sync()}finally{await h.close()}
  try{await link(tmp,file)}catch(e){if(codeOf(e)==='EEXIST')return false;throw e}
  // Atomic create-if-absent in same directory; never replace a pinned world.
  // Best effort directory durability (directory sync not supported on Windows).
  try{const d=await open(dirname(file),'r');try{await d.sync()}finally{await d.close()}}catch(e){if(!['EISDIR','EPERM','ENOTSUP','EINVAL'].includes(codeOf(e)))throw e}
  return true
 }catch{throw err('CACHE','Не удалось безопасно закрепить OSM snapshot')}finally{try{await unlink(tmp)}catch{}}
}
async function downloadVector(centre:Location){
 const {vectorTiles}=await import('./vector-download.ts')
 const {vectorSnapshot}=await import('./vector-convert.ts')
 const boxes=osmBounds(centre)
 const {tiles,date}=await vectorTiles(boxes)
 const raw=vectorSnapshot(tiles,date,boxes)
 const parsed=parseOverpass(raw)
 if(!parsed.vector||!parsed.all.ways.size)throw err('INVALID','Нет геометрии OpenFreeMap для этой точки')
 return {raw,parsed}
}
const pending=new Map<string,Promise<OsmSnapshot>>()
/** Reuse immutable raw bytes even with provider disabled/offline. Operator
 * config only; neither URL nor cache path may originate from a player. */
export function loadOsmLayer(centre:Location,localOnly=false,vector=false,validateVector?:(s:OsmSnapshot)=>void):Promise<OsmSnapshot>{
 try{centre=normalize(centre)}catch(e){return Promise.reject(e)}
 const file=osmSnapshotFile(centre),dir=dirname(file),old=pending.get(file)
 if(old)return old;if(pending.size>=maxActive)return Promise.reject(err('BUSY','Подготовка других OSM-районов · повторите позже'))
 const task=(async()=>{const hit=await readCache(file,centre);if(hit)return hit
  // A pinned world always wins. Explicit custom providers retain their own data.
  if(bundledOsmCentre(centre)){
   const bundle=bundleAt(centre)!
   const packed=await readFile(new URL('../geo/'+bundle.file,import.meta.url))
   if(sha(packed)!==bundle.sha)throw err('INVALID','Повреждён встроенный снимок OSM')
   return snapshot(gunzipSync(packed,{maxOutputLength:rawLimit}),centre,false)
  }
  if(localOnly)throw err('CACHE','Закреплённый снимок OSM больше не доступен. Повторите выбор района.')
  const covering=await coveringSource(dir,centre)
  if(covering){
   // Same immutable source digest/date across individually clipped districts.
   // Pin only the small reference, never copy a full regional extract per pan.
   const result=snapshot(covering.raw,centre,false,covering.parsed);result.imported=covering.imported
   await budget(dir)
   if(await publish(file,centre,covering.raw,covering.parsed,covering.imported,covering.ref))return result
   const winner=await readCache(file,centre);if(!winner)throw err('CACHE','Не найден закреплённый OSM snapshot');return winner
  }
  configuredEndpoint();await budget(dir)
  const {raw,parsed}=vector?await downloadVector(centre):await download(centre)
  if(parsed.testFixture&&!loopback(configuredEndpoint()))throw err('INVALID','Тестовые данные допустимы только из локального mock-провайдера')
  // Validate conversion before committing the raw snapshot. If another worker
  // wins the atomic publish, serve its pinned bytes, not different geometry.
  const result=snapshot(raw,centre,false,parsed)
  if(vector)validateVector?.(result)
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
 const bundle=bundleAt(centre)
 if(bundle){
  const packed=await readFile(new URL('../geo/'+bundle.file,import.meta.url))
  if(sha(gunzipSync(packed,{maxOutputLength:rawLimit}))!==sha(raw))throw err('CACHE','Встроенный район уже связан с исходной геометрией')
 }
 const result=snapshot(raw,centre,false,parsed);result.imported=imported
 await budget(dir)
 if(await publish(file,centre,raw,parsed,imported))return result
 const winner=await readCache(file,centre)
 if(!winner||winner.digest!==result.digest)throw err('CACHE','Другой снимок уже закреплён; не заменяем его')
 return winner
}
/** Operator installs one complete, explicitly covered source before any
 * individual playable district exists. No network, no player upload, no
 * overwrite; SHA-addressed original bytes plus receipt shared by aliases. */
export async function registerOsmCoverage(centre:Location,raw:Buffer,receipt:OsmImportReceipt,date:string){
 centre=normalize(centre);const imported=checkedImport(receipt,centre),parsed=parseOverpass(raw)
 if(parsed.testFixture)throw err('INVALID','Искусственный тестовый снимок нельзя импортировать')
 if(!Number.isFinite(Date.parse(date))||new Date(Date.parse(date)).toISOString()!==parsed.date)throw err('INVALID','Дата манифеста и источника не совпадает')
 if(parsed.partition!==undefined){
  checkedPartition(parsed.partition,centre,parsed.date)
  if(!same(imported.coverage,osmBounds(centre)))throw err('INVALID','Составной снимок одного района не подтверждает более широкое покрытие')
 }
 const digest=sha(raw),dir=dirname(osmSnapshotFile(centre)),file=coveragePath(dir,digest)
 const existing=async()=>{
  const origin=await peekCentre(file);if(!origin)return false
  const source=await readSourceBytes(file,origin,false)
  if(!source?.imported||source.head.digest!==digest||source.head.date!==parsed.date||!same(source.imported,imported))throw err('CACHE','Эта OSM-выгрузка уже зарегистрирована с другими исходными сведениями')
  return true
 }
 if(!await existing()){await budget(dir);if(!await publish(file,centre,raw,parsed,imported)&&!await existing())throw err('CACHE','Не удалось закрепить исходную OSM-выгрузку')}
 return {digest,date:parsed.date,source:'openstreetmap' as const,license:osmLicense,elements:parsed.elements,coverage:imported.coverage}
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
