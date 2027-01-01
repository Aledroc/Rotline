import {createHash} from 'node:crypto'
import {copyFileSync,mkdirSync,readFileSync,appendFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {join} from 'node:path'

const manifest=JSON.parse(readFileSync('geo/manifest.json'))
const notices=readFileSync('dist/THIRD-PARTY-NOTICES.md','utf8')
for(const name of ['pixi.js','d3-geo','topojson-client','world-atlas'])assert.ok(notices.includes('## '+name+' - '),name)
assert.equal(manifest.source.license,'ODbL-1.0')
mkdirSync('dist/geo',{recursive:true})
const publish=(name,digest)=>{
 const file=join('geo',name)
 if(digest)assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),digest,file)
 copyFileSync(file,join('dist',file))
}
for(const area of manifest.areas)publish(area.path,area.sha256)
publish('report.json',manifest.reportDigest)
publish('manifest.json')
for(const b of JSON.parse(readFileSync('worldgen/osm-bundles.json'))){publish(b.file,b.sha);if(b.archive)publish(b.archive,b.archiveSha)}
copyFileSync('LICENSES.md','dist/LICENSES.md')
appendFileSync('dist/THIRD-PARTY-NOTICES.md','\n\n'+readFileSync('LICENSES.md','utf8'))
// Pinned MIT RFC6902 implementation is bundled in client and standalone server.
appendFileSync('dist/THIRD-PARTY-NOTICES.md','\n\n## fast-json-patch 3.1.1 - MIT\nSource: https://github.com/Starcounter-Jack/JSON-Patch/tree/9d313ac01916e525e9204074f06e5295edec491b\n\n'+readFileSync('vendor/json-patch/LICENSE.txt','utf8'))
console.log('Геоданные, сведения об источниках и отчёт привязок включены в dist')

for(const file of ['@mapbox/vector-tile/LICENSE.txt','@mapbox/point-geometry/LICENSE','pbf/LICENSE']){
 appendFileSync('dist/THIRD-PARTY-NOTICES.md','\n\n## '+file+'\n'+readFileSync('node_modules/'+file,'utf8'))
}
