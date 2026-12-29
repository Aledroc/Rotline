import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads'
import {locationKey} from '../earth.ts'
import {identify,OSM,terrainNames} from './catalog.ts'
import {attachView,firstView,type InitialView} from './sync.ts'
import {unpack} from './pack.ts'
import {syntheticLayer} from './terrain.ts'
import {generate} from './generate.ts'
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
 const {terrain,lat,lon}=spot
 if(locationKey(lat,lon)+'~'+terrain!==key)throw Error('Нужна точка суши')
 const layer=syntheticLayer(key,terrain)
 return generate(layer,{name:terrainNames[terrain],id:key,kind:'synthetic',mode:'fill',lat,lon,
  source:'synthetic-v2',date:'',seed:key,terrain}).scene
}
if(!isMainThread&&workerData?.task==='prepareDistrict'){
 const scene=buildScene(workerData.key)
 parentPort!.postMessage({map:scene.map,view:firstView(scene)})
}

const cache=new Map<string,Promise<Scene>>()
let loading=0
/** Expensive imports are isolated from the 20 Hz loop. Concurrent visitors share one map. */
export function loadScene(key:string):Promise<Scene>{
 const existing=cache.get(key)
 if(existing)return existing
 if(loading>=2||!identify(key))return Promise.reject(Error('Регион временно недоступен'))
 loading++
 const task=new Promise<Scene>((resolve,reject)=>{
  const worker=new Worker(new URL('./loader.ts',import.meta.url),{workerData:{task:'prepareDistrict',key}})
  worker.once('message',({map,view}:{map:DistrictMap,view:InitialView})=>{
   try{
    const scene=createScene(map)
    attachView(scene,view)
    resolve(scene)
   }catch(e){reject(e)}
  })
  worker.once('error',reject)
  worker.once('exit',code=>{if(code)reject(Error('Сборка района прервана'))})
 }).finally(()=>{loading--})
 cache.set(key,task)
 task.catch(()=>{if(cache.get(key)===task)cache.delete(key)})
 if(cache.size>3)cache.delete(cache.keys().next().value!)
 return task
}
