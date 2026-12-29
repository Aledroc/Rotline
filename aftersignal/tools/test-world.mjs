import {tmpdir} from 'node:os'
import {join,basename} from 'node:path'
import {mkdtempSync,writeFileSync,readFileSync,readdirSync,lstatSync,unlinkSync,rmdirSync,existsSync} from 'node:fs'
import {district} from '../sim.ts'

const [command,token]=process.argv.slice(2)
const prefix='rotline-test-'
const marker='rotline-test-world-v1'
const root=tmpdir()
if(command==='new'){
 const folder=mkdtempSync(join(root,prefix))
 const id=basename(folder).slice(prefix.length)
 writeFileSync(join(folder,'test.id'),marker+' '+id,{flag:'wx'})
 writeFileSync(join(folder,'test.world.json'),JSON.stringify(district('')),{flag:'wx'})
 console.log('Чистый тестовый мир',id)
 console.log('npm run test:world -- serve '+id)
 console.log('npm run test:world -- clean '+id)
}else{
 if(!/^[a-zA-Z0-9]{6}$/.test(token||''))throw Error('Нужен короткий идентификатор тестового мира')
 const folder=join(root,prefix+token)
 const tag=join(folder,'test.id'),running=join(folder,'active.pid')
 if(!lstatSync(folder).isDirectory()||!lstatSync(tag).isFile()||readFileSync(tag,'utf8')!==marker+' '+token)
  throw Error('Нет метки тестового мира')
 if(existsSync(running)){
  const pid=Number(readFileSync(running,'utf8'))
  if(!Number.isSafeInteger(pid)||pid<=1)throw Error('Неизвестный владелец тестового мира')
  try{process.kill(pid,0);throw Error('Сначала завершите тестовый сервер')}
  catch(e){if(e.code!=='ESRCH')throw e}
  unlinkSync(running)
 }
 if(command==='serve'){
  writeFileSync(running,String(process.pid),{flag:'wx'})
  process.on('exit',()=>{if(existsSync(running))unlinkSync(running)})
  process.env.SAVE=join(folder,'test.world.json')
  process.env.PORT??='5180'
  await import('../server.ts')
 }else if(command==='clean'){
  const files=readdirSync(folder,{withFileTypes:true})
  const allowed=/^test\.world\.json(?:\.[a-z0-9.,~-]{1,90}\.world\.json)?(?:\.wal)?(?:\.tmp)?$/
  if(files.some(f=>!f.isFile()||!(f.name==='test.id'||allowed.test(f.name))))
   throw Error('Есть сторонние файлы. Очистка отменена.')
  for(const f of files)if(f.name!=='test.id')unlinkSync(join(folder,f.name))
  unlinkSync(tag);rmdirSync(folder)
  console.log('Удалено только тестовое сохранение',token)
 }else throw Error('Команды new, serve, clean')
}
