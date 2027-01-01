import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {latestCheckpoint,materializeCheckpoint} from '../persistence/checkpoint-record.ts'
const [name,offline]=process.argv.slice(2)
assert.ok(name&&offline==='--offline'&&process.argv.length===4,'Usage: node tools/materialize-checkpoint.mjs /path/to/world.json --offline (server MUST be stopped)')
const file=resolve(name),{latest}=latestCheckpoint(file)
assert.ok(latest,'No existing checkpoint')
const state=materializeCheckpoint(file,file+'.wal',latest)
console.log(JSON.stringify({checkpoint:file,tick:state.t,previousFormat:latest.format,format:'json'}))
