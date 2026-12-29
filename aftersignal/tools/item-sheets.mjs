import {readFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

export async function sheet(pose,check=false){
 const meta=JSON.parse(readFileSync('assets/svg/items.json'))
 const {columns,size}=meta,list=Object.entries(meta.sprites),rows=Math.ceil(list.length/columns)
 const canvas=createCanvas(size*columns,size*rows),c=canvas.getContext('2d')
 const details=new Set(JSON.parse(readFileSync('data.json')).items.map(d=>d.id))
 const hashes=new Set(),core=new Set()
 let margin=size
 for(const [i,[id,binding]] of list.entries()){
  assert.equal(binding.index,i)
  const file=readFileSync(binding[pose])
  const sprite=await loadImage(file)
  assert.equal(sprite.width,size,id);assert.equal(sprite.height,size,id)
  const x=i%columns*size,y=Math.floor(i/columns)*size
  c.drawImage(sprite,x,y)
  if(!check)continue
  const raw=file.toString()
  for(const part of ['shape','material','function','grip'])assert.ok(raw.includes('id="'+id+'_'+pose+'_'+part+'"'),id)
  const pixels=c.getImageData(x,y,size,size).data
  let filled=0
  for(let j=3;j<pixels.length;j+=4){
   if(pixels[j]<10)continue
   const x=(j>>2)%size,y=Math.floor((j>>2)/size)
   margin=Math.min(margin,x,y,size-1-x,size-1-y)
   assert.ok(x>0&&y>0&&x<size-1&&y<size-1,id+' · обрезан контур')
   filled++
  }
  assert.ok(filled>160,id+' · пустая ячейка')
  const digest=createHash('sha256').update(pixels).digest('hex')
  if(details.has(id))core.add(digest)
  hashes.add(digest)
 }
 if(check){
  assert.equal(core.size,details.size)
  assert.equal(hashes.size,list.length,'Повтор рисунка предмета')
  console.log(pose,canvas.width+' × '+canvas.height,'полей от',margin,'px · отличающихся растров',hashes.size,
   'из',list.length,'· приоритетных',core.size)
 }
 return canvas.toBuffer('image/png')
}
export function itemSheets(){
 const cache=new Map()
 const make=key=>{
  if(!cache.has(key))cache.set(key,sheet(key,process.env.NODE_ENV==='production'))
  return cache.get(key)
 }
 return {
  name:'rotline-item-sheets',
  configureServer(server){
   server.middlewares.use(async(req,res,next)=>{
    const pose=req.url?.match(/^\/sheets\/(icon|floor)\.png(?:\?|$)/)?.[1]
    if(!pose){next();return}
    try{res.setHeader('content-type','image/png');res.end(await make(pose))}
    catch(error){next(error)}
   })
  },
  async buildStart(){
   if(process.env.NODE_ENV!=='production')return
   for(const pose of ['icon','floor'])this.emitFile({type:'asset',fileName:'sheets/'+pose+'.png',source:await make(pose)})
  }
 }
}
