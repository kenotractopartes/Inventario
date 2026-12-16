import {getStore} from '@netlify/blobs'
import {createHash} from 'node:crypto'
import {recibir} from '../lib/sol/recepcion.mjs'
const roles=new Set(["a1279afb06667ba1f5b599498c76301655de6aeca8b06ec62915e02eac711261", "6df956534ddc3e2d9e057ebbf7b64c2f9f7a4d9d59499351ab8ea185b266b92e"])
const patio='https://fotonas.tractopartes.com'
const origenes=[patio,'https://tractopartes.com','https://www.tractopartes.com']
export const config={rateLimit:{windowLimit:18,windowSize:60,aggregateBy:['ip']}}
const consultaIrvin='0679d8d6e13d1f0318df026481b1f2598e82df665594b039a24986ab3bf67610'
async function permiso(req){
 const token=req.headers.get('authorization')?.match(/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/)?.[1]
 if(!token||token.length>4096||!process.env.FIREBASE_API_KEY)return false
 const res=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(process.env.FIREBASE_API_KEY),{
 method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token}),redirect:'error',signal:AbortSignal.timeout(5000)})
 if(!res.ok)return false
 const user=(await res.json()).users?.[0]
 if(!user?.localId||user.disabled)return false
 const id=createHash('sha256').update(user.localId).digest('hex')
 if(roles.has(id))return 'gestion'
 return id===consultaIrvin?'consulta':false
}
export default async function handler(req,ctx){
 const origen=req.headers.get('origin')
 if(new URL(req.url).hostname!=='gleaming-dolphin-832596.netlify.app'||!origenes.includes(origen))return new Response(null,{status:403})
 const headers={'Access-Control-Allow-Origin':origen,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'}
 const fin=(status,data={})=>Response.json(data,{headers,status})
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST'||!ctx.ip)return fin(403)
 try{
  const store=getStore({name:'piezas-privadas-v1',consistency:'strong'})
  if(req.headers.get('content-type')?.startsWith('multipart/form-data;')){
   const r=await recibir(req,{store,admitir:async()=>!!ctx.ip})
   return fin(r.status,await r.json())
  }
  const acceso=origen===patio&&await permiso(req)
  if(!acceso)return fin(403)
  const {accion,clave,conocidas=[]}=await req.json()
  if(acceso==='consulta'&&!['lista','ficha','contacto'].includes(accion))return fin(403)
  if(accion==='lista'){
   const {blobs}=await store.list({prefix:'solicitudes/'})
   if(!Array.isArray(conocidas)||conocidas.length>10000)return fin(400)
   const prev=new Set(conocidas)
   const claves=blobs.filter(b=>/^solicitudes\/[a-f0-9]{64}$/.test(b.key))
   const faltan=claves.filter(b=>!b.etag||!prev.has(b.etag))
   const fichas=await Promise.all(faltan.slice(0,24).map(async b=>{
    const row=await store.getWithMetadata(b.key,{type:'json',consistency:'strong'})
    const {pieza,folio,fecha,estado,situacion}=row.data
    return {clave:b.key.slice(12),etag:b.etag||row.etag,pieza,folio,fecha,estado,situacion}
   }))
   return fin(200,{puedeCerrar:acceso==='gestion',fichas,mas:faltan.length>24,vigentes:claves.map(b=>b.key.slice(12))})
  }
  if(!['ficha','contacto','cerrar'].includes(accion)||typeof clave!=='string'||!(/^[a-f0-9]{64}$/).test(clave))return fin(400)
  const key='solicitudes/'+clave
  const row=await store.getWithMetadata(key,{type:'json',consistency:'strong'})
  if(!row)return fin(404)
  const {pieza,folio,fecha,estado,whatsapp,foto,situacion}=row.data
  if(accion==='ficha')return fin(200,{pieza,folio,fecha,estado,situacion})
  if(accion==='contacto')return fin(200,{whatsapp,foto})
  const result=await store.setJSON(key,{...row.data,situacion:'cerrada'},{onlyIfMatch:row.etag})
  return fin(result.modified?200:409)
 }catch{return fin(503)}
}
