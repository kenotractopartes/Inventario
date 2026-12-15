import sharp from 'sharp'
import {solicitar,candidatos} from './core.mjs'
import {createHash} from 'node:crypto'
const campos=['id','pieza','estado','whatsapp','acepto','foto']
const fail=()=>{throw Error('Solicitud inválida')}
async function normalizar(f){
 if(!f)return
 if(!['image/jpeg','image/png'].includes(f.type)||!f.size||f.size>5000000)fail()
 const raw=Buffer.from(await f.arrayBuffer())
 if(f.type==='image/jpeg'?!raw.subarray(0,3).equals(Buffer.from([255,216,255])):raw.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')fail()
 const entrada=sharp(raw,{limitInputPixels:24000000,failOn:'warning'})
 const m=await entrada.metadata()
 if(m.pages>1||'image/'+m.format!==f.type)fail()
 // Volver a codificar sin EXIF, ubicación ni nombre original.
 for(const width of [1024,720,480]){
  const jpeg=await entrada.clone().rotate().resize(width,width,{fit:'inside',withoutEnlargement:true}).flatten({background:'#fff'}).jpeg({quality:74}).toBuffer()
  if(jpeg.length<=320000)return jpeg
 }
 fail()
}
export async function recibir(req,{store,admitir,fecha=new Date()}){
 const fin=(status,obj={})=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}})
 if(req.method!=='POST'||!['https://tractopartes.com','https://www.tractopartes.com','https://fotonas.tractopartes.com'].includes(req.headers.get('Origin')))return fin(403)
 if(!req.headers.get('content-type')?.startsWith('multipart/form-data;'))return fin(415)
 if(Number(req.headers.get('content-length'))>5100000)return fin(413)
 try{
  if(!await admitir())return fin(429)
  const reader=req.body?.getReader()
  if(!reader)return fin(400)
  let total=0
  const partes=[]
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   total+=value.byteLength
   if(total>5100000){await reader.cancel();return fin(413)}
   partes.push(value)
  }
  let data
  try{
   const f=await new Response(Buffer.concat(partes),{headers:{'Content-Type':req.headers.get('content-type')}}).formData()
   for(const k of f.keys())if(!campos.includes(k)||f.getAll(k).length!==1)fail()
   for(const k of ['id','pieza','whatsapp','acepto'])if(typeof f.get(k)!=='string')fail()
   if((f.has('estado')&&!/^(?:[1-9]|[12]\d|3[012])$/.test(f.get('estado')))||f.get('acepto')!=='true')fail()
   data={id:f.get('id'),pieza:f.get('pieza'),whatsapp:f.get('whatsapp'),acepto:true,foto:await normalizar(f.get('foto'))}
  }catch{return fin(400)}
  const folio=await solicitar(store,data,fecha)
  const key=createHash('sha256').update(data.id).digest('hex')
  const saved=await store.getWithMetadata('solicitudes/'+key,{type:'json',consistency:'strong'})
  if(saved?.data?.folio!==folio)return fin(503)
  return fin(201,{folio})
 }catch(e){return fin(e.message==='Solicitud inválida'?400:503)}
}
// La autorización se evalúa en el servidor antes de leer incluso el índice.
export async function revisar({autorizar,listar,inventario,avisadas}){
 if(!await autorizar())throw Error('Sin acceso')
 const filas=new Map(),avisos=[]
 for await(const item of listar()){
  if(item.situacion!=='pendiente'||filas.has(item.folio))continue
  const ids=[...new Set(candidatos(item.pieza,inventario).map(x=>x._id).filter(Boolean))].sort()
  const clave=JSON.stringify([item.folio,...ids])
  if(!avisadas.has(clave))avisos.push({folio:item.folio,clave})
  filas.set(item.folio,{folio:item.folio,pieza:item.pieza,estado:item.estado,fecha:item.fecha,ids})
 }
 return {pendientes:filas.size,filas:[...filas.values()],avisos}
}
export async function detalle(folio,{autorizar,buscar}){
 if(!await autorizar()||!/^SOL-[A-F0-9]{16}$/.test(folio))throw Error('Sin acceso')
 const item=await buscar(folio)
 if(item?.folio!==folio||item.situacion!=='pendiente')throw Error('No disponible')
 const {whatsapp,foto}=item
 return {whatsapp,foto}
}
