import {getStore} from '@netlify/blobs'
import {randomUUID} from 'node:crypto'
import {servicio} from '../lib/servicio.mjs'

// El mismo permiso de lectura que protege la tarjeta. Nunca registrar la URL ni el token.
async function esTitular(token){
 if(!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)||token.length>4096)return false
 const u=new URL('https://inventario-julio-26-default-rtdb.firebaseio.com/eugenio_metricas/contacto/leido.json')
 u.searchParams.set('auth',token)
 const r=await fetch(u,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4500)})
 return r.ok&&Number.isFinite(await r.json())
}
const sal=randomUUID(), ventana=new Map()
let minuto
function permitir(actor,t){
 if(minuto!==t){ventana.clear();minuto=t}
 if(ventana.size>5000)return false
 const n=(ventana.get(actor)||0)+1
 ventana.set(actor,n)
 return n<=20
}
export const config={rateLimit:{windowLimit:30,windowSize:60,aggregateBy:['ip']}}
export default async function(req,context){
 if(new URL(req.url).hostname!=='gleaming-dolphin-832596.netlify.app')return new Response(null,{status:403})
 const store=getStore({name:'tma-intenciones-v1',consistency:'strong'})
 return servicio({store,esTitular,permitir,sal})(req,context.ip)
}
