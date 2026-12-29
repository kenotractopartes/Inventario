import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {firma} from '../tools/mejoras-patio.mjs';
import {agrupar,generar} from '../tools/generar-piezas-seo.mjs';
const leer=n=>readFileSync('web/'+n+'.js','utf8');
const p={familia:'cofres',titulo:'Cofre: Modelo 1'};
const foto=id=>({web:'https://firebasestorage.googleapis.com/v0/b/inventario-julio-26.appspot.com/o/'+id+'.jpg?token=PRUEBA'});
const f={...p,web:true,media:[foto(1)],precioWeb:230};
const s={version:2,revision:12,total:2,piezas:{a:p,b:p},detalles:{revision:12,porPieza:{a:{},b:{}}}};
test('elige un solo ejemplar con más vistas, rechaza bajas y conserva precio por ID',()=>{
 const fichas={a:f,b:{...f,media:[foto(2),foto(3)],precioWeb:0}};
 const [g]=agrupar(s,fichas);
 assert.equal(g.unidad,'b');assert.equal(g.fotos.length,2);
 assert.deepEqual(g.cotizables,['a']);
 assert.equal(agrupar(s,fichas,{},new Set([foto(1).web.split('?')[0]+'?alt=media']))[0].unidad,'a');
 for(const estado of ['vendida','apartada','desarmado']){
   const [sin]=agrupar(s,{a:{...f,[estado]:true}});
   assert(!sin.imagen&&!sin.cotizables);
 }
 assert(![...generar(s,fichas).archivos.values()].join('').includes('PRUEBA'));
});
async function estado(stock,revision=12,precio=f){
 const aviso={},link={href:'https://fotonas.tractopartes.com/catalogo.html?pieza=a#cofres'};
 const ficha={dataset:{patio:JSON.stringify(['a','b'].map(id=>[id,firma(p,{})])),ejemplar:'a',precios:'["a"]'},
 querySelector:k=>({'[data-estado]':aviso,'.live':link}[k])};
 const doc={querySelector:()=>ficha,addEventListener(){}};
 const fetch=async url=>({ok:true,json:async()=>url.includes('_ts')?revision:url.includes('fichas_publicas')?precio:stock});
 await vm.runInNewContext(leer('estado-patio').replace('  revisar();','  return revisar();'),{document:doc,fetch,URL,AbortSignal,crypto,TextEncoder});
 return [aviso.textContent,link.href];
}
test('precio individual, sustitución, cambio de versión, venta final y fallo de lectura',async()=>{
 assert.match((await estado(s))[0],/230/);
 assert.doesNotMatch((await estado(s,12,{...f,apartada:true}))[0],/230/);
 const [txt,link]=await estado({...s,piezas:{b:p},total:1});
 assert.match(link,/pieza=b/);assert.doesNotMatch(txt,/230/);
 for(const [texto,url] of [await estado(s,13),await estado(null),await estado({...s,total:0,piezas:{}}),
 await estado({...s,piezas:{a:p},total:1,detalles:{revision:12,porPieza:{a:{modelo:'otro'}}}})]){
   assert.doesNotMatch(texto,/Modelo en patio|230/);assert.doesNotMatch(url,/pieza=/);
 }
});
test('solo el anuncio de su propia ficha se agrega al texto y al evento',()=>{
 for(const code of ['isx','eaton','isx%0A999']){
 const a={href:'https://wa.me/528121529279?text=Hola%0A%0AOrigen%3A+web',hostname:'wa.me',dataset:{cotizacionNombre:'ISX'}};
 const win={tmaFolios:true},events={};
 vm.runInNewContext(leer('cotizaciones-fichas'),{URLSearchParams,URL,window:win,document:{createElement:()=>({}),head:{appendChild(){}},querySelectorAll:()=>[a],addEventListener:(k,v)=>events[k]=v},location:{pathname:'/piezas/compresores/compresor-isx-6e446a866a4c/',search:'?utm_source=google&utm_medium=cpc&utm_campaign=tma_busqueda_prueba&utm_content='+code+'&anuncio=123'}});
 events.click({isTrusted:true,type:'click',button:0,target:{closest:()=>a}});
 assert.equal(win.dataLayer.at(-1)[2].page_title,'ISX');
 assert.equal(a.dataset.cotizacionNombre,code==='isx'?'[G-isx-123] ISX':'ISX');
 assert.equal(a.href.includes('G-isx-123'),code==='isx');
 assert.equal(win.dataLayer.at(-1)[2].referencia_anuncio,code==='isx'?'G-isx-123':undefined);
 }
});
import {comercial} from '../tools/mejoras-patio.mjs';
test('las referencias repetidas se leen una sola vez',()=>{
 assert.equal(comercial({familia:{id:'turbos'},titulo:'Turbo ISX con VGT CM870 ISXconVGT CM870',specs:[['modelo','ISXconVGT CM870']]}),'Turbo ISX con VGT CM870');
});
