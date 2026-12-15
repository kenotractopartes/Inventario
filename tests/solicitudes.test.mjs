import {recibir,revisar,detalle} from '../netlify/lib/sol/recepcion.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import sharp from 'sharp'
const rows=new Map()
const store={getWithMetadata:async k=>rows.get(k),set:async(k,s,opt)=>{
 assert(opt.onlyIfNew)
 if(rows.has(k))return {modified:false}
 rows.set(k,{data:JSON.parse(s),etag:randomUUID()})
 return {modified:true}
}}
const foto=await sharp({create:{width:1400,height:600,channels:3,background:'white'}}).withExif({IFD0:{Artist:'Simulado'}}).png().toBuffer()
const id=randomUUID()
const solicitud={id,pieza:'Motor ISX',whatsapp:'2000000000',acepto:'true',foto:new Blob([foto],{type:'image/png'})}
const opciones={store,admitir:async()=>true,fecha:new Date('2026-12-13T22:00:00Z')}
async function enviar(datos={},op={},origin='https://fotonas.tractopartes.com'){
 const body=new FormData()
 for(const [k,v] of Object.entries({...solicitud,...datos}))if(v!==undefined)body.append(k,v)
 return recibir(new Request('https://ejemplo.invalid',{method:'POST',headers:{Origin:origin},body}),{...opciones,...op})
}
for(const datos of [{estado:'0'},{acepto:'false'},{foto:new Blob([foto],{type:'image/jpeg'})},{foto:new Blob(['fake'],{type:'image/png'})},{otro:'x'}])assert.equal((await enviar(datos)).status,400)
assert.equal((await enviar({}, {},'https://ejemplo.invalid')).status,403)
assert.equal((await enviar({},{admitir:async()=>false})).status,429)
assert.equal((await enviar({},{store:{}})).status,503)
assert.equal(rows.size,0)
const respuestas=await Promise.all([enviar(),enviar()])
for(const r of respuestas)assert.equal(r.status,201)
assert.deepEqual(await respuestas[0].json(),await respuestas[1].json())
assert.equal(rows.size,1)
assert.equal((await enviar({pieza:'Otra'})).status,400)
const item=[...rows.values()][0].data
assert(!Object.hasOwn(item,'estado'))
assert.equal((await enviar({estado:'19'})).status,201)
const m=await sharp(Buffer.from(item.foto,'base64')).metadata()
assert(!m.exif&&m.width===1024&&m.format==='jpeg')
const ctx={autorizar:async()=>false,listar:()=>[item,item],inventario:[],avisadas:new Set(),buscar:()=>item}
await assert.rejects(revisar(ctx));await assert.rejects(detalle(item.folio,ctx))
ctx.autorizar=async()=>true
await assert.rejects(detalle('SOL-0000000000000000',ctx))
assert.equal((await detalle(item.folio,ctx)).whatsapp,solicitud.whatsapp)
for(const n of [0,1]){
 if(n)ctx.inventario.push({_id:'a',tipo:'Motor',modelo:'ISX',condicion:'Usado'})
 const res=await revisar(ctx)
 assert.equal(res.pendientes,1);assert.equal(res.avisos.length,1);assert.equal(res.filas[0].ids.length,n)
 assert(!JSON.stringify(res).includes(solicitud.whatsapp)&&!JSON.stringify(res).includes(item.foto))
 ctx.avisadas.add(res.avisos[0].clave)
 assert.equal((await revisar(ctx)).avisos.length,0)
}
assert.equal((await enviar({id:randomUUID(),foto:undefined})).status,201)
console.log('OK domingo, consumidor desconectado, foto limpia, cuota, permisos, reintento, reconexión, aviso y coincidencia futura')
