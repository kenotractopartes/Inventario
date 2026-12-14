import {createHash} from 'node:crypto'
const hash=x=>createHash('sha256').update(x).digest('hex')
const requireValue=(flag)=>{if(!flag)throw Error('Solicitud inválida')}
const okId=id=>requireValue(typeof id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
const clean=(s,n)=>{requireValue(typeof s==='string'&&s.trim()&&s.length<=n&&!/[\p{Cc}<>\u202e]/u.test(s));return s.trim()}
async function cas(store,key,update){
 for(let i=0;i<30;i++){
  const row=await store.getWithMetadata(key,{type:'json',consistency:'strong'})
  const {next,reply}=update(row?.data)
  if(!next)return reply
  const result=await store.set(key,JSON.stringify(next),row?{onlyIfMatch:row.etag}:{onlyIfNew:true})
  if(result.modified)return reply
  await new Promise(r=>setTimeout(r,5+Math.random()*25))
 }
 throw Error('Reintentar')
}
export async function solicitar(store,{id,pieza,whatsapp,estado,acepto,foto},fecha=new Date()){
 okId(id);requireValue(acepto===true&&Number.isInteger(estado)&&estado>=1&&estado<=32)
 requireValue(typeof whatsapp==='string'&&/^[2-9]\d{9}$/.test(whatsapp))
 pieza=clean(pieza,180);requireValue(pieza.length>=3)
 // La función de entrada debe decodificar y recomprimir antes de esta capa.
 if(foto)requireValue(Buffer.isBuffer(foto)&&foto.length<=320000&&foto[0]===255&&foto[1]===216&&foto.at(-1)===217&&foto.at(-2)===255)
 const campos={pieza,whatsapp,estado,acepto,foto:foto?.toString('base64')||null}
 const digest=hash(JSON.stringify(campos)),key=hash(id)
 const folio='SOL-'+key.slice(0,16).toUpperCase()
 return cas(store,'solicitudes/'+key,prev=>{
  if(prev){requireValue(prev.digest===digest);return {reply:folio}}
  return {next:{...campos,digest,folio,fecha:fecha.toISOString(),situacion:'pendiente'},reply:folio}
 })
}
export function candidatos(pieza,items){
 const normal=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const palabras=pieza.toLowerCase().split(/\s+/).map(normal).filter(s=>s.length>1&&!['de','para','del','con','una','un'].includes(s))
 return palabras.length?items.filter(i=>{
  const t=normal([i.familia,i.titulo,i.tipo,i.marca,i.modelo,i.motor,i.condicion].join(' '))
  return palabras.every(p=>t.includes(p))
 }):[]
}
