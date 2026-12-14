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
// Primer sufijo asignable en cada serie. El historial anterior se conserva intacto.
const inicio={META:342,WEB:14,CAT:1,INV:1}
const serie=canal=>canal==='FB'||canal==='IG'?'META':canal
function asignar(data,canal){
 const filas=Object.values(data.entradas)
 // Solo leer el formato global anterior o la versión nueva completa.
 const valido=data.version===undefined?data.ultimo===filas.length:
   data.version===2&&data.total===filas.length
 if(!valido||filas.length>=50000)throw Error('Revisar archivo')
 const grupo=serie(canal),usados=new Set()
 for(const row of filas){
  if(serie(row.canal)!==grupo)continue
  const [red,sufijo]=row.folio.split('-')
  if(red!==row.canal||!/^[1-9]\d{0,14}$/.test(sufijo))throw Error('Revisar folio')
  usados.add(Number(sufijo))
 }
 // Los registros globales pueden ocupar números sueltos de esta serie.
 let numero=inicio[grupo]
 while(usados.has(numero))numero++
 return {folio:canal+'-'+numero,total:filas.length+1}
}
// Control de velocidad y origen en la función antes de invocar este módulo.
export async function intencion(store,{id,canal,producto,referencia},fecha=new Date()){
 okId(id);requireValue(['WEB','CAT','INV','FB','IG'].includes(canal))
 const pieza=clean(producto,160)
 requireValue(!/@|https?:|(?:\d[ -]?){10}/i.test(pieza))
 const ref=referencia?clean(referencia,210):''
 requireValue(!ref||/^[\w.:-]+$/.test(ref)||/^\/piezas\/[a-z0-9-]+\/[a-z0-9-]+\/$/.test(ref))
 const key=hash(id)
 if(canal==='INV')requireValue(/^[a-zA-Z0-9_.:-]+$/.test(ref))
 if(canal==='WEB')requireValue(/^[a-zA-Z0-9_.-]+$/.test(ref))
 return cas(store,'intenciones',prev=>{
  const data=prev??{ultimo:0,entradas:{}}
  const actual=data.entradas[key]
  if(actual){
   requireValue(actual.canal===canal&&actual.pieza===pieza&&actual.ref===ref)
   return {reply:actual.folio}
  }
  const {folio,total}=asignar(data,canal)
  data.entradas[key]={folio,canal,pieza,ref,fecha:fecha.toISOString()}
  // Un escritor antiguo debe fallar cerrado en vez de volver al contador global.
  return {next:{version:2,total,entradas:data.entradas},reply:folio}
 })
}
