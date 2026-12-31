import {existsSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import type {IncomingMessage,ServerResponse} from 'node:http'
import {locationKey} from '../earth.ts'
import {OSM,identify,worldCode} from './catalog.ts'

type Register={points:Record<string,string>,queue:string[]}
/** Public terrain codes and optional import requests, isolated from characters and saves. */
export function directory(base:string){
 const path=base+'.atlas.world.json'
 const data:Register=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{points:{},queue:[]}
 const builtin=new Map(OSM.flatMap(r=>[r.map,r.fill]).map(h=>[worldCode(h.id),h.id]))
 return async function(req:IncomingMessage,res:ServerResponse,url:URL){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/json')
  const respond=(status:number,body={})=>res.writeHead(status).end(JSON.stringify(body))
  if(req.method==='GET'){
   const code=url.searchParams.get('code')||''
   const key=builtin.get(code)??(Object.hasOwn(data.points,code)?data.points[code]:'')
   if(!key||worldCode(key)!==code)return respond(404)
   return respond(200,{key})
  }
  if(req.method!=='POST'||req.headers['content-type']!=='application/json'||
   req.headers['sec-fetch-site']==='cross-site')return respond(400)
  try{
   let raw=''
   for await(const part of req){raw+=part;if(raw.length>256)return respond(413)}
   const {key,operation}=JSON.parse(raw)
   const spot=typeof key==='string'&&identify(key)
   if(!spot||spot.terrain==='training'||(!spot.mapped&&key!==locationKey(spot.lat,spot.lon)+'~'+spot.terrain))return respond(400)
   const code=worldCode(key)
   const next={...data}
   if(operation==='store'){
    if(builtin.has(code)||data.points[code]===key)return respond(200,{code})
    if(data.points[code]||Object.keys(data.points).length>=4096)return respond(409)
    next.points={...data.points,[code]:key}
   }else if(operation==='queue'&&(!spot.mapped||spot.dynamic)){
    const place=key.split('~')[0].replace(/^osm-/,'')
    if(data.queue.includes(place))return respond(200,{queued:true})
    if(data.queue.length>=4096)return respond(409)
    next.queue=[...data.queue,place]
   }else return respond(400)
   writeFileSync(path+'.tmp',JSON.stringify(next),{flush:true})
   renameSync(path+'.tmp',path)
   Object.assign(data,next)
   return respond(200,operation==='queue'?{queued:true}:{code})
  }catch{return respond(400)}
 }
}
