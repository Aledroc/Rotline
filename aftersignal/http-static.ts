import {createReadStream,statSync} from 'node:fs'
import {extname,resolve,sep} from 'node:path'
import type {IncomingMessage,ServerResponse} from 'node:http'
const root=resolve('dist')
const mime:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.md':'text/plain; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.gz':'application/gzip','.woff2':'font/woff2'}
export function serve(req:IncomingMessage,res:ServerResponse,path:string){
 if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end()
 const file=resolve(root,path==='/'?'index.html':path.slice(1))
 const type=mime[extname(file)]
 if(!file.startsWith(root+sep)||!type)return res.writeHead(404).end()
 const stat=statSync(file,{throwIfNoEntry:false})
 if(!stat?.isFile())return res.writeHead(404).end()
 res.writeHead(200,{'Content-Type':type,'Content-Length':stat.size,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'})
 if(req.method==='HEAD')return res.end()
 createReadStream(file).on('error',()=>res.destroy()).pipe(res)
}
