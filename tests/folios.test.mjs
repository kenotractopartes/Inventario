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
assert.equal(new Set(folios).size,50)
for(const [patron,inicio,n] of [[/^WEB-/,14,10],[/^(FB|IG)-/,342,20],[/^CAT-/,1,10],[/^INV-/,1,10]]){
 const numeros=folios.slice(0,50).filter(x=>patron.test(x)).map(x=>Number(x.split('-')[1])).sort((a,b)=>a-b)
 assert.deepEqual(numeros,Array.from({length:n},(_,i)=>inicio+i))
}
assert.equal(await intencion(conexion(),{...datos[0],id:randomUUID()}),'WEB-24')
await assert.rejects(intencion(conexion(),{...datos[0],canal:'IG'}))
await assert.rejects(intencion(conexion(),{...datos[0],canal:'ML'}))
}
{
 const {createHash}=await import('node:crypto')
 const clave=id=>createHash('sha256').update(id).digest('hex')
 const anterior={id:randomUUID(),canal:'INV',producto:'Motor',referencia:'motor'}
 const entradas={
  [clave(randomUUID())]:{canal:'FB',folio:'FB-1',pieza:'Motor',ref:'a',fecha:'2026-01-01T01:00:00.000Z'},
  [clave(anterior.id)]:{canal:'INV',folio:'INV-2',pieza:'Motor',ref:'motor',fecha:'2026-01-01T02:00:00.000Z'}
 }
 rows.set('intenciones',{data:{ultimo:2,entradas},etag:randomUUID()})
 abierto=true
 const alta=canal=>intencion(store,{...anterior,id:randomUUID(),canal})
 assert.equal(await alta('FB'),'FB-342')
 assert.equal(await alta('WEB'),'WEB-14')
 assert.equal(await alta('IG'),'IG-343')
 assert.equal(await alta('INV'),'INV-1')
 assert.equal(await alta('INV'),'INV-3')
 assert.equal(await intencion(store,anterior),'INV-2')
 assert.equal(await alta('CAT'),'CAT-1')
 const lista=async folio=>(await (await enviar({...historial,folio},panel,'simulacion')).json()).entradas
 const ultimos=await lista('')
 assert.equal(ultimos.length,8)
 assert.equal(ultimos[0].folio,'CAT-1')
 assert.equal((await lista('inv-2'))[0].folio,'INV-2')
 const guardado=rows.get('intenciones').data
 assert.equal(guardado.ultimo,undefined)
 guardado.total++
 await assert.rejects(alta('FB'))
 console.log('OK migración, huecos, búsqueda, fecha y contador inconsistente')
}
