import {floorOf,layoutMap} from '../interiors/layout.ts'
import type {Interior} from '../interiors/model.ts'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'
import {locationKey} from '../earth.ts'
import {trainingLayer} from './training.ts'
import {identify,OSM,terrainNames,TRAINING} from './catalog.ts'
import {attachView,firstView,type InitialView} from './sync.ts'
import {unpack} from './pack.ts'
import {syntheticLayer} from './terrain.ts'
import {generate,generateLive} from './generate.ts'
import {loadOsmLayer,type OsmSnapshot} from './osm-provider.ts'
import {bundleAt,localOsmCentre} from './osm-cache-path.ts'
import {districtLoads} from './district-loads.ts'
import {createScene,type DistrictMap,type Scene} from './scene.ts'

export function buildScene(key:string,verify=false){
 const spot=identify(key)
 if(!spot)throw Error('Неверный код района')
 for(const area of OSM){
  if(area.map.id!==key&&area.fill.id!==key)continue
  const buffer=readFileSync(new URL('../geo/'+area.path,import.meta.url))
  const digest=createHash('sha256').update(buffer).digest('hex')
  if(digest!==area.sha256)throw Error('Повреждён пакет района '+area.path)
  const scene=unpack(JSON.parse(gunzipSync(buffer).toString('utf8')),key===area.map.id?'map':'fill',verify)
  if(scene.map.header.id!==key)throw Error('Не совпадает идентификатор района')
  return scene
 }
 if(spot.dynamic)throw Error('Динамический район загружается только через worker')
 const {terrain,lat,lon}=spot
 if(key===TRAINING)return generate(trainingLayer(),{name:'Зелёная лампа',id:key,kind:'synthetic',mode:'map',
  lat,lon,source:'gdd-training-v1',date:'',seed:'green-lamp',terrain}).scene
 if(locationKey(lat,lon)+'~'+terrain!==key)throw Error('Нужна точка суши')
 const layer=syntheticLayer(key,terrain)
 return generate(layer,{name:terrainNames[terrain],id:key,kind:'synthetic',mode:'fill',lat,lon,
  source:'synthetic-v2',date:'',seed:key,terrain}).scene
}
export async function buildLiveScene(key:string,localOnly=false,rebuild=false,vector=false){
 const spot=identify(key)
 if(!spot?.dynamic)return buildScene(key)
 let prepared:Scene|undefined
 const snapshot=await loadOsmLayer(spot,localOnly,vector,source=>{
  // A bad download must not pin an unplayable world over a future retry.
  prepared=liveDistrict(key,spot,source)
  requiredFloors(prepared)
 })
 if(prepared&&prepared.map.header.source===snapshot.digest)return prepared
 const bundle=bundleAt(spot)
 if(!rebuild&&bundle?.archive&&bundle.source===snapshot.digest){
  const packed=readFileSync(new URL('../geo/'+bundle.archive,import.meta.url))
  if(createHash('sha256').update(packed).digest('hex')!==bundle.archiveSha)throw Error('Повреждён пакет OSM')
  const data=JSON.parse(gunzipSync(packed).toString('utf8'))
  const scene=unpack(data,'map')
  if(scene.map.header.id!==key||scene.map.header.source!==snapshot.digest)throw Error('Не совпадает район OSM')
  // The same version guard as saved worlds. Regenerate on a layout upgrade.
  if(data.interiorVersion===scene.interiorVersion){
   const {results}=layoutMap(scene)
   for(const floor of data.floors as Interior[]){
    const plan=scene.plans.get(floor.id)
    if(!plan)throw Error('Неизвестный этаж пакета OSM')
    results.set(floor.id,{plan,floor,errors:floor.errors})
   }
  }
  return scene
 }
 return liveDistrict(key,spot,snapshot)
}
function liveDistrict(key:string,spot:{lat:number,lon:number},snapshot:OsmSnapshot){
 const {lat,lon}=spot
 // Geographical geometry is OSM; game roles/interiors remain authored.
 const terrain=Math.abs(lat)>=66.5?'polar':snapshot.layer.features.length>30?'city':snapshot.layer.features.length>0?'rural':'forest'
 const name=(snapshot.testFixture?'ТЕСТОВЫЙ СНИМОК · ':'OSM ')+lat.toFixed(4)+', '+lon.toFixed(4)
 const scene=generateLive(snapshot.layer,{...(snapshot.vector?{vector:true}:{}),name,id:key,kind:'osm',mode:'map',lat,lon,source:snapshot.digest,date:snapshot.date,seed:key.slice(0,-4),terrain}).scene
 if(snapshot.testFixture){scene.map.header.testFixture=true;scene.map.overview.header.testFixture=true}
 return scene
}
function requiredFloors(scene:Scene){
 const floors:Interior[]=[]
 for(const s of scene.map.places){
  if(!s.plan)continue
  const f=floorOf(scene,scene.plans.get(s.plan))
  if(!f)throw Error('Недоступная точка задания '+s.plan)
  floors.push(f)
 }
 return floors
}
if(!isMainThread&&workerData?.task==='prepareDistrict'){
 try{
 const scene=await buildLiveScene(workerData.key,workerData.localOnly===true,false,workerData.vector===true)
 const floors=requiredFloors(scene)
 parentPort!.postMessage({map:scene.map,view:firstView(scene),floors})
 }catch(error){const e=error as Error&{code?:string,status?:number};parentPort!.postMessage({error:{message:e.message,code:e.code,status:e.status}})}
}

const scheduledScene=districtLoads<Scene>((key,localOnly,vector)=>new Promise<Scene>((resolve,reject)=>{
  const worker=new Worker(new URL(import.meta.url.endsWith('.mjs')?'./loader.mjs':'./loader.ts',import.meta.url),{workerData:{task:'prepareDistrict',key,localOnly,vector}})
  worker.once('message',({map,view,floors,error}:{map:DistrictMap,view:InitialView,floors:Interior[],error?:{message:string,code?:string,status?:number}})=>{
   if(error){reject(Object.assign(new Error(error.message),{code:error.code,status:error.status}));return}
   try{
    const scene=createScene(map)
    const {results}=layoutMap(scene)
    for(const f of floors)results.set(f.id,{plan:scene.plans.get(f.id)!,floor:f,errors:f.errors})
    attachView(scene,view)
    resolve(scene)
   }catch(e){reject(e)}
  })
  worker.once('error',reject)
  // Promise settles on message first. A clean exit without any message is a
  // failed load too; leaving it unresolved would permanently consume a slot.
  worker.once('exit',code=>reject(Error(code?'Сборка района прервана':'Сборка района завершилась без данных')))
}))
/** Expensive imports are isolated from the 20 Hz loop. Concurrent visitors share one map. */
export const loadSceneStatus=scheduledScene.status
export function loadScene(key:string,signal?:AbortSignal,vector=false):Promise<Scene>{
 const spot=identify(key)
 if(!spot)return Promise.reject(Error('Неверный код района'))
 // Match buildLiveScene: only dynamic districts can require an external source.
 return scheduledScene(key,()=>!spot.dynamic||localOsmCentre(spot),signal,vector)
}
