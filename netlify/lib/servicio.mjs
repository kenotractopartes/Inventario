import {intencion} from './core.mjs'
import {createHmac} from 'node:crypto'
const permitidos=new Map([
 ['https://tractopartes.com',['WEB','INV']],['https://www.tractopartes.com',['WEB','INV']],
 ['https://fotonas.tractopartes.com',['CAT','INV','FB','IG']],
 ['https://kenotractopartes.github.io',['HISTORIAL']]
])
// El almacenamiento debe admitir transacciones y lectura fuerte. No aceptar el origen como identidad.
export function servicio({store,esTitular,permitir,sal,ahora=()=>new Date()}){
 if(!store||typeof esTitular!=='function'||typeof permitir!=='function'||!sal||sal.length<32)throw Error('Configuración incompleta')
 return async function atender(req,ip){
  const origen=req.headers.get('origin'),canales=permitidos.get(origen)
  if(!canales)return new Response(null,{status:403})
  const headers={'Access-Control-Allow-Origin':origen,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'private, no-store','Vary':'Origin','Content-Type':'application/json'}
  const fin=(status,obj)=>new Response(obj?JSON.stringify(obj):null,{status,headers})
  if(req.method==='OPTIONS')return fin(204)
  if(req.method!=='POST')return fin(405)
  if(!ip||!/^application\/json(;|$)/i.test(req.headers.get('content-type')||''))return fin(400)
  const len=Number(req.headers.get('content-length'))
  if(len>1500)return fin(413)
  try{
   const clock=ahora(),period=Math.floor(clock.getTime()/60000)
   const actor=createHmac('sha256',sal).update(period+'|'+ip).digest('hex')
   if(!await permitir(actor,period))return fin(429)
   const reader=req.body?.getReader()
   if(!reader)return fin(400)
   const parts=[];let total=0
   for(;;){
    const {value,done}=await reader.read()
    if(done)break
    total+=value.length
    if(total>1500){await reader.cancel();return fin(413)}
    parts.push(value)
   }
   let data
   try{data=JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{return fin(400)}
   if(!data||!canales.includes(data.canal))return fin(403)
   if(data.canal==='HISTORIAL'){
    const m=/^Bearer ([^\s]+)$/.exec(req.headers.get('authorization')||'')
    if(!m||!(await esTitular(m[1])))return fin(403)
    const folio=String(data.folio??'').trim().toUpperCase()
    if(folio&&!/^(WEB|CAT|INV|FB|IG)-[1-9]\d{0,14}$/.test(folio))return fin(400)
    const registro=await store.getWithMetadata('intenciones',{type:'json',consistency:'strong'})
    if(!registro)return fin(200,{entradas:[]})
    if(!registro.data?.entradas)return fin(503)
    const rows=Object.values(registro.data.entradas).filter(row=>!folio||row.folio===folio)
    rows.sort((a,b)=>Number(b.folio.split('-')[1])-Number(a.folio.split('-')[1]))
    return fin(200,{entradas:rows.slice(0,50).map(({folio,canal,pieza,ref,fecha})=>({folio,canal,pieza,ref,fecha}))})
   }
   if(Object.keys(data).some(k=>!['canal','producto','referencia','id'].includes(k)))return fin(400)
   if(!data.referencia||typeof data.referencia!=='string')return fin(400)
   if(data.canal==='CAT'&&!/^\/piezas\/[a-z0-9-]+\/[a-z0-9-]+\/$/.test(data.referencia))return fin(400)
   if(['FB','IG'].includes(data.canal)&&!/^[\w.:-]{1,120}$/.test(data.referencia))return fin(400)
   const folio=await intencion(store,data,clock)
   return fin(200,{folio})
  }catch(e){return fin(e.message==='Solicitud inválida'?400:503)}
 }
}
