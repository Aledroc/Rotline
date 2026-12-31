import {build} from 'esbuild'
import {mkdirSync,cpSync,writeFileSync,mkdtempSync,readFileSync,existsSync,appendFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
const root=mkdtempSync(resolve('../Rotline-Wispbyte-'))
const app=join(root,'server')
mkdirSync(app)
const result=await build({entryPoints:{main:'server.ts',loader:'worldgen/loader.ts'},outdir:app,platform:'node',format:'esm',target:'node22',bundle:true,external:['vite'],metafile:true,
 banner:{js:"import {createRequire as __requireFrom} from 'node:module'; const require=__requireFrom(import.meta.url);"},
 outExtension:{'.js':'.mjs'},define:{'process.env.NODE_ENV':'"production"'}})
cpSync('dist',join(root,'dist'),{recursive:true})
cpSync('dist/geo',join(root,'geo'),{recursive:true})
const notices=join(root,'dist','THIRD-PARTY-NOTICES.md')
for(const dep of new Set(Object.keys(result.metafile.inputs).map(s=>s.match(/^node_modules\/([^/]+)/)?.[1]).filter(Boolean))){
 for(const file of ['LICENSE','LICENSE.md','LICENSE.txt','LICENSE-MIT']){
 const path=join('node_modules',dep,file)
 if(existsSync(path)){appendFileSync(notices,'\n\n## '+dep+'\n\n'+readFileSync(path,'utf8'));break}
 }
}
writeFileSync(join(root,'package.json'),JSON.stringify({name:'rotline',private:true,type:'module',main:'index.js',scripts:{start:'node index.js'},engines:{node:'>=22'}},null,2))
writeFileSync(join(root,'index.js'),`import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
process.env.NODE_ENV='production'
process.env.ROTLINE_OSM_PREWARM=process.env.ROTLINE_OSM_PREWARM||'volgograd'
process.env.PORT=process.env.PORT||process.env.SERVER_PORT||'10178'
mkdirSync('saves',{recursive:true})
process.env.SAVE=process.env.SAVE||'saves/world.json'
await import('./server/main.mjs')
`)
cpSync('WISPBYTE.md',join(root,'WISPBYTE.md'))
console.log(root)
