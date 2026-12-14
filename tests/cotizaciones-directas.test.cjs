const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(__dirname+'/../web/cotizaciones-catalogo.js','utf8');
function sim(referrer='',iframe=false,tienda=false){
  const handlers={},sent=[],parent={postMessage:(m,o)=>sent.push([m,o])};
  const listen=(name,fn)=>{(handlers[name]??=[]).push(fn)};
  const win={addEventListener:listen};win.parent=iframe?parent:win;
  const doc={referrer,addEventListener:listen,querySelector:()=>({contentWindow:parent})};
  const ctx={window:win,document:doc,URL,location:{origin:tienda?'https://tractopartes.com':'https://fotonas.tractopartes.com',pathname:tienda?'/detalle-producto/product/prueba':'/catalogo.html'}};
  vm.runInNewContext(src,ctx);vm.runInNewContext(src,ctx);
  return {sent,win,parent,fire:(t,e)=>handlers[t].forEach(fn=>fn(e))};
}
const link={hostname:'wa.me',dataset:{cotizacionClave:'motor/1',cotizacionNombre:'Motor de prueba'}};
const evt=(a=link)=>({type:'click',button:0,isTrusted:true,target:{closest:()=>a}});
for(const ref of ['','https://tractopartes.com/','https://fotonas.tractopartes.com/piezas/a/b/','https://www.google.com/','about:blank']){
 test('Pantalla completa '+ref,()=>{
  const x=sim(ref);x.fire('click',evt());assert.equal(x.win.dataLayer.length,1);
  const [,name,info]=x.win.dataLayer[0];assert.equal(name,'cotizar_pieza');
  assert.equal(info.page_location,'https://fotonas.tractopartes.com/catalogo/pieza/motor%2F1');assert.equal(x.sent.length,0);
 });
}
test('Marco de tienda mide una vez en el padre',()=>{
 const x=sim('https://tractopartes.com/',true);x.fire('click',evt());
 assert.equal(x.sent.length,1);assert.equal(x.win.dataLayer,undefined);
 const tienda=sim('',false,true);
 for(const source of [null,tienda.parent])tienda.fire('message',{data:x.sent[0][0],source,origin:'https://fotonas.tractopartes.com'});
 assert.equal(tienda.win.dataLayer.length,1);
});
test('No contar visita, otro destino, botón general ni evento artificial',()=>{
 const x=sim();x.fire('click',evt({...link,dataset:{}}));x.fire('click',evt({...link,hostname:'example.org'}));x.fire('click',{...evt(),isTrusted:false});assert.equal(x.win.dataLayer,undefined);
});
test('La tienda conserva la firma de integridad de Leadway',()=>{
 const hash=require('node:crypto').createHash('sha384').update(fs.readFileSync(__dirname+'/../web/cotizaciones.js')).digest('base64')
 assert.equal(hash,'BRiMHKpnX+JD2uL4Nmw6WInaxN/sHP4FEccwtH8wQW1SaiL25EtkeSCu5+zx40l9')
 assert.match(fs.readFileSync(__dirname+'/../catalogo.html','utf8'),/src="web\/cotizaciones-catalogo\.js\?/)
})
