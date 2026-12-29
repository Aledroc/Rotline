import fs from 'node:fs'
import {createHash} from 'node:crypto'
import parser from 'osm-pbf-parser'
import {once} from 'node:events'
const file=process.argv[2]||'liechtenstein.osm.pbf'
const digest=createHash('sha256').update(fs.readFileSync(file)).digest('hex')
if(digest!=='83e3683f01fce4e289c6c37c2eb1f4cdcfed1bf4708d0ce9dba5d9b8aec4005a')throw Error('Снимок PBF не соответствует редакции 261228')
const nodes=new Map(),ways=[]
const source=fs.createReadStream(file)
const stream=source.pipe(parser())
stream.on('data',batch=>{
 for(const item of batch){
 if(item.type==='node')nodes.set(item.id,[item.lon,item.lat])
 if(item.type==='way'&&(item.tags.building||item.tags.highway))ways.push(item)
 }
})
await once(stream,'end')
ways.sort((a,b)=>a.id-b.id)
const round=x=>Math.round(x*100)/100
const regions={}
for(const [name,lat,lon] of [['Вадуц',47.141,9.521],['Шелленберг',47.231,9.546]]){
 const cos=Math.cos(lat*Math.PI/180)
 const roads=[],buildings=[]
 for(const w of ways){
 const points=w.refs.map(id=>nodes.get(id)).filter(Boolean).map(([x,y])=>[round(995+(x-lon)*111320*cos),round(960+(y-lat)*111150)])
 if(!points.some(([x,y])=>x>760&&x<1230&&y>780&&y<1140))continue
 if(w.tags.building&&w.refs.at(-1)===w.refs[0]){
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
 const x=round((Math.min(...xs)+Math.max(...xs))/2),y=round((Math.min(...ys)+Math.max(...ys))/2)
 if(x>=872&&x<=1118&&y>=896&&y<=1026&&Math.max(...xs)-Math.min(...xs)>=8&&Math.max(...ys)-Math.min(...ys)>=7)buildings.push({x,y,id:w.id})
 }
 const kind=w.tags.highway
 if(!['primary','secondary','tertiary','residential','service','unclassified','living_street'].includes(kind)||w.tags.tunnel)continue
 const width=kind==='service'?4:kind==='primary'?9:6
 for(let j=1;j<points.length;j++){
 const [x,y]=points[j-1],[u,v]=points[j]
 if(Math.max(x,u)<850||Math.min(x,u)>1140||Math.max(y,v)<870||Math.min(y,v)>1050)continue
 roads.push({x,y,u,v,width,id:w.id})
 }
 }
 console.log(name,roads.length,buildings.length)
 regions[[lat,lon].join(',')]={name,roads,buildings}
}
fs.writeFileSync('regions.json',JSON.stringify({digest,regions},null,1))
