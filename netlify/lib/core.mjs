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
  if(data.ultimo!==Object.keys(data.entradas).length||data.ultimo>=50000)throw Error('Revisar archivo')
  const numero=data.ultimo+1
  requireValue(Number.isSafeInteger(numero)&&numero>0)
  const folio=canal+'-'+numero
  data.entradas[key]={folio,canal,pieza,ref,fecha:fecha.toISOString()}
  data.ultimo=numero
  return {next:data,reply:folio}
 })
}
