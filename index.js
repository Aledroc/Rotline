const {execFileSync} = require('node:child_process')
const {existsSync, readFileSync, writeFileSync, mkdirSync} = require('node:fs')
const {createHash} = require('node:crypto')
const {join} = require('node:path')

if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error('Rotline: select Node.js 24 or newer in Wispbyte Startup.')
  process.exit(1)
}
process.chdir(__dirname)
mkdirSync('saves', {recursive:true})
process.env.SAVE ||= join(process.cwd(), 'saves', 'world.json')
process.chdir('aftersignal')
const run = file => execFileSync(process.execPath, [file, ...(file.endsWith('vite.js') ? ['build'] : [])], {stdio:'inherit'})
const lock = createHash('sha256').update(readFileSync('package-lock.json')).update(process.version).digest('hex')
const matches = (file, value) => existsSync(file) && readFileSync(file,'utf8') === value
const installed = 'node_modules/.rotline-install'
if (!matches(installed, lock)) {
  console.log('Rotline: installing dependencies')
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['ci','--include=dev','--no-audit','--no-fund'], {stdio:'inherit', shell:process.platform === 'win32'})
  writeFileSync(installed, lock)
}
let revision
try {
  revision = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
} catch { /* Rebuild on every start for uploads without Git. */ }
const stamp = 'dist/.rotline-revision'
if (!revision || !matches(stamp, revision + lock) || !existsSync('dist/index.html')) {
  console.log('Rotline: building client')
  process.env.RAYON_NUM_THREADS ||= '1'
  run('node_modules/vite/bin/vite.js')
  run('tools/package-data.mjs')
  if (revision) writeFileSync(stamp, revision + lock)
}
process.env.NODE_ENV = 'production'
// The requested Volgograd district is warmed on the server, not downloaded by browsers.
process.env.ROTLINE_OSM_PREWARM ||= 'volgograd'
import('./aftersignal/server.ts').catch(error => {console.error(error); process.exit(1)})
