import {renameSync} from 'node:fs'

// Windows can briefly deny replacement while a reader has the old file open.
// Retry only the atomic rename, never remove the previous save.
export function replaceSave(path:string,temporary=path+'.tmp',rename=renameSync,windows=process.platform==='win32'){
 for(let attempt=0;;attempt++){
  try{return rename(temporary,path)}
  catch(error){
   if(!windows||attempt>=4||(error as NodeJS.ErrnoException).code!=='EPERM')throw error
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1<<attempt)
  }
 }
}
