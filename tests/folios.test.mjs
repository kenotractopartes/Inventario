import {intencion} from '../netlify/lib/core.mjs'
import {servicio} from '../netlify/lib/servicio.mjs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const rows=new Map()
const store={async getWithMetadata(k){return structuredClone(rows.get(k))},
 async set(k,value,cond){
 const old=rows.get(k)
 if(old?old.etag!==cond.onlyIfMatch:!cond.onlyIfNew)return {modified:false}
 rows.set(k,{data:JSON.parse(value),etag:randomUUID()})
 return {modified:true}}}
let abierto=true
const crear=()=>servicio({store,esTitular:async t=>t==='simulacion',permitir:async()=>abierto,sal:randomUUID()})
const patio='https://fotonas.tractopartes.com', panel='https://kenotractopartes.github.io'
const clic={canal:'CAT',id:randomUUID(),producto:'Motor',referencia:'/piezas/motores/motor-de-prueba/'}
const historial={canal:'HISTORIAL',folio:'cat-1'}
const enviar=(data,origin=patio,t='',method='POST')=>crear()(new Request('https://example.invalid/',{headers:{Origin:origin,'content-type':'application/json',authorization:t?'Bearer '+t:''},method,body:method==='POST'?JSON.stringify(data):null}),'192.0.2.1')
for(const [x,code] of [[enviar(clic,patio,'','GET'),405],[enviar(clic,patio,'','OPTIONS'),204],[enviar(clic,'https://example.invalid'),403],[enviar({...clic,telefono:'dato'}),400],[enviar({...clic,producto:'x'.repeat(1600)}),413]]){
 assert.equal((await x).status,code)
}
assert.equal(rows.size,0)
for(let i=0;i<2;i++)assert.deepEqual(await (await enviar(clic)).json(),{folio:'CAT-1'})
for(const [o,t] of [[patio,'simulacion'],[panel,''],[panel,'ajeno']])assert.equal((await enviar(historial,o,t)).status,403)
let r=await enviar(historial,panel,'simulacion')
assert.equal(r.headers.get('cache-control'),'private, no-store')
assert.equal((await r.json()).entradas[0].folio,'CAT-1')
abierto=false
assert.equal((await enviar(clic)).status,429)
console.log('OK origen, rechazo, reintentos, cupo, historial privado y búsqueda')

{
const rows=new Map()
function conexion(){return {
 async getWithMetadata(k){return structuredClone(rows.get(k))},
 async set(k,s,c){
 const old=rows.get(k)
 if(old?c.onlyIfMatch!==old.etag:!c.onlyIfNew)return {modified:false}
 rows.set(k,{data:JSON.parse(s),etag:randomUUID()})
 return {modified:true}
 }}}
const canales=['WEB','FB','IG','CAT','INV']
const datos=Array.from({length:50},(_,i)=>({id:randomUUID(),canal:canales[i%5],producto:'Motor',referencia:'isx'}))
const folios=await Promise.all([...datos,...datos].map(x=>intencion(conexion(),x)))
assert.deepEqual(folios.slice(0,50),folios.slice(50))
assert.equal(new Set(folios.map(f=>f.split('-')[1])).size,50)
assert.equal(await intencion(conexion(),{...datos[0],id:randomUUID()}),'WEB-51')
await assert.rejects(intencion(conexion(),{...datos[0],canal:'IG'}))
await assert.rejects(intencion(conexion(),{...datos[0],canal:'ML'}))
}
