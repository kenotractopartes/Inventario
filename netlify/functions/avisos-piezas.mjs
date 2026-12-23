import {getStore} from '@netlify/blobs'
import {createHash,createPublicKey,verify} from 'node:crypto'

// Lector interno de la Mini. Sólo se publica la huella de la clave pública.
const pin='bb79f4572c56f9410643d86b20b974fc43096c4881095f4d38988683b9cba5d7'
export const config={rateLimit:{windowLimit:15,windowSize:60,aggregateBy:['ip']}}
export default async function handler(req){
 const fail=()=>new Response(null,{status:403})
 const url=new URL(req.url)
 if(req.method!=='POST'||url.hostname!=='gleaming-dolphin-832596.netlify.app'||req.headers.has('origin'))return fail()
 let known
 try{
  const publicBytes=Buffer.from(req.headers.get('x-reader')||'','base64url')
  if(publicBytes.length!==32||createHash('sha256').update(publicBytes).digest('hex')!==pin)return fail()
  const key=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:publicBytes.toString('base64url')},format:'jwk'})
  const body=await req.text()
  if(body.length>240000||!verify(null,Buffer.from('avisos-v1\n'+body),key,Buffer.from(req.headers.get('x-proof')||'','base64url')))return fail()
  const {ts,seen}=JSON.parse(body)
  if(!Number.isSafeInteger(ts)||Math.abs(ts-Date.now())>60000||!Array.isArray(seen))return fail()
  known=new Set(seen)
 }catch{return fail()}
 try{
  const store=getStore({name:'piezas-privadas-v1',consistency:'strong'})
  const {blobs}=await store.list({prefix:'solicitudes/'})
  const keys=blobs.map(b=>b.key).filter(k=>/^solicitudes\/[a-f0-9]{64}$/.test(k)&&!known.has(k.slice(12,28)))
  const items=await Promise.all(keys.slice(0,20).map(async k=>{
   const {pieza,fecha,folio}=await store.get(k,{type:'json'})
   if(folio!=='SOL-'+k.slice(12,28).toUpperCase()||typeof pieza!=='string'||!Number.isFinite(Date.parse(fecha)))throw Error()
   return {pieza,fecha,folio}
  }))
  return Response.json({items,more:keys.length>20},{headers:{'cache-control':'private, no-store'}})
 }catch{return new Response(null,{status:503})}
}

