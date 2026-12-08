const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const S=require('../catalogo-stock.js');
let n=0;const check=(label,f)=>{f();n++;console.log('OK',label);};
const p=(id,extra={})=>({id,familia:'transmisiones',modelo:'RTLO',motor:'Eaton',...extra});
const inv=(items,revision=100)=>({_ts:revision,piezas:items});
const base=inv([p('a'),p('b',{estado:'core'}),p('c',{vendida:true}),p('d',{apartada:true}),p('e',{estado:'reparacion'}),p('f',{faltante:true}),p('g',{desarmado:true}),p('h',{bajoPedido:true}),p('i',{noWeb:true}),p('j',{familia:'ricardo'})]);
check('solo disponible, también sin foto',()=>assert.deepEqual(Object.keys(S.construir(base).piezas),['a']));
check('familias completas',()=>{for(const f of S.familias)assert.equal(S.construir(inv([p('x',{familia:f.id})])).total,1);});
check('reconstruido explícito y estado desconocido',()=>{assert(S.disponible(p('x',{estado:'reconstruido'})));assert(!S.disponible(p('x',{estado:'otra cosa'})));});
check('no repite IDs ni acepta inventario inválido',()=>{for(const d of [null,{},inv([p('a'),p('a')]),inv([p('a/b')]),inv([null]),inv([],0)])assert.throws(()=>S.construir(d));});
check('cero disponible válido en RTDB que omite objeto vacío',()=>{const x=S.construir(inv([]));delete x.piezas;assert(S.valido(x));assert(S.igual(x,S.construir(inv([]))));});
check('lista explícita sin importes ni datos personales',()=>{const x=S.construir(inv([p('a',{precioWeb:999,precioSugerido:777,proveedor:'PRIVADO',notas:'PRIVADO',_key:'PRIVADO',extras:{costo:555,cliente:'PRIVADO'}})]));assert(!JSON.stringify(x).match(/precio|PRIVADO|costo|proveedor|cliente|_key/));assert(!S.valido({...x,total:4}));});
check('fotos comparten claves vigentes',()=>{assert.equal(S.construir(inv([p('x',{modelo:'RT-LO',marca:'EATON'})])).piezas.x.modelKey,'transmisiones::rtlo::eaton');assert.equal(S.construir(inv([p('x',{familia:'motores'})])).piezas.x.modelKey,'');});
check('paridad de claves con función canónica de Inventario',()=>{
 const h=fs.readFileSync(require('path').join(__dirname,'../index.html'),'utf8'),ctx={};
 vm.createContext(ctx);
 vm.runInContext(h.match(/var FAMILIAS_FOTOS_MODELO = [^;]+;/)[0]+h.slice(h.indexOf('function _normClave('),h.indexOf('function _modelKeyDeId(')),ctx);
 for(const familia of S.familias.map(x=>x.id))for(const modelo of ['RT-LO 16913','N14 / CELECT','___', '',0,123,null])for(const marca of ['EATON',null,'D.D / CAT']){
   const piece=p('test',{familia,modelo,marca});
   assert.equal(S.construir(inv([piece])).piezas.test.modelKey,ctx._modelKey(piece));
 }
});
function io(data,actual=null){let cloud=structuredClone(data),dest=structuredClone(actual),writes=0,online=true;return {conectado:()=>online,leer:async()=>structuredClone(cloud),transaccion:async fn=>{const x=fn(structuredClone(dest));if(x!==undefined){dest=structuredClone(x);writes++;}return structuredClone(dest)},set:x=>cloud=structuredClone(x),off:()=>online=false,get:()=>dest,writes:()=>writes};}
(async()=>{
 let x=io(base);assert.equal((await S.sincronizar(x)).total,1);assert.equal(x.writes(),1);await S.sincronizar(x);assert.equal(x.writes(),1);n++;console.log('OK idempotencia');
 x=io(base,S.construir(inv([p('a',{vendida:true})],200)));await assert.rejects(S.sincronizar(x));assert.equal(x.writes(),0);n++;console.log('OK pestaña atrasada no resucita stock');
 x=io(base,S.construir(inv([],100)));await assert.rejects(S.sincronizar(x),/misma revisión/);assert.equal(x.writes(),0);n++;console.log('OK revisión contradictoria no sobrescribe');
 x=io(base);let trans=x.transaccion;x.transaccion=async fn=>{const out=await trans(fn);x.set(inv([p('a',{vendida:true})],101));return out};assert.equal((await S.sincronizar(x)).total,0);n++;console.log('OK venta concurrente converge al último inventario');
 x=io(base);x.off();await assert.rejects(S.sincronizar(x),/conexión/);assert.equal(x.writes(),0);n++;
 x=io(base);x.transaccion=async()=>{throw Error('PERMISSION_DENIED')};await assert.rejects(S.sincronizar(x),/PERMISSION_DENIED/);n++;
 // Actual public rendering/listeners in a VM. No Firebase, analytics or real data.
 const html=fs.readFileSync(require('path').join(__dirname,'../catalogo.html'),'utf8'), listeners={}, errs={};
 const els={app:{innerHTML:''},'wa-general':{},'buscar-pieza':{value:'',addEventListener(){}},galeria:{open:false,addEventListener(){}},'galeria-visor':{replaceChildren(){}}};
 const FotosPatio=vm.runInNewContext(fs.readFileSync(require.resolve('../web/fotos-patio.js'),'utf8')+';FotosPatio',{URL});
 const c={console,FotosPatio,URLSearchParams,gtag(){},CatalogoStock:S,CatalogoBusqueda:require('../catalogo-busqueda.js'),location:{hash:''},window:{addEventListener(){},scrollTo(){}},document:{getElementById:id=>els[id],head:{appendChild(){}},createElement:()=>({}),addEventListener(){}},clearTimeout(){},setTimeout(){},firebase:{initializeApp(){},database:()=>({ref:path=>({off(){delete listeners[path];},on:(ev,fn,err)=>{listeners[path]=fn;errs[path]=err;}})})}};
 vm.createContext(c);for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))if(m[1].trim())vm.runInContext(m[1],c);
 c.FICHAS={a:{media:[{t:'image',web:'https://example.test/propia.jpg'}]}};
 c.MEDIA={modelo:{media:[{t:'image',web:'https://example.test/modelo.jpg'}]}};
 assert.equal(c.fotosDe({_id:'a',modelKey:'modelo'})[0].web,'https://example.test/propia.jpg');
 assert.equal(c.fotosDe({_id:'sin-foto',modelKey:'modelo'})[0].web,'https://example.test/modelo.jpg');
 assert.match(FotosPatio.referencia('motores','Detroit Serie 60'),/#tma-ref-verde$/);
 assert.match(FotosPatio.referencia('motores','Caterpillar C15'),/#tma-ref-amarillo$/);
 assert.match(FotosPatio.referencia('motores','Cummins ISX15'),/#tma-ref-rojo$/);
 assert.match(FotosPatio.referencia('otros','Modelo sin marca'),/#tma-ref-gris$/);
 n++;console.log('OK foto individual tiene prioridad y modelo sirve de respaldo');
 const foto={t:'foto',hd:'https://example.test/foto.jpg'}, video={t:'video',url:'https://example.test/video.mp4'};
 c.FICHAS.a.media=[foto,video];assert.deepEqual(Array.from(c.mediosDe({_id:'a',modelKey:'modelo'})),[foto,video]);
 c.FICHAS.a.media=[video];c.PZ=S.construir(base).piezas;const tarjeta=c.tarjetasPiezas([{...S.construir(base).piezas.a,_id:'a'}]);
 assert.match(tarjeta,/data-galeria="\[&quot;a&quot;\]"/);assert.match(tarjeta,/1 video/);assert(!tarjeta.includes('Todavía no le tomamos foto'));n++;
 c.PZ={a:{familia:'motores'},b:{familia:'motores',modelKey:'modelo'}};
 c.FICHAS={a:{media:[foto]},b:{media:[video]}};
 c.MEDIA={modelo:{media:[foto]}};
 assert.deepEqual(Array.from(c.recursosGaleria(['a','b']),r=>r.medio),[foto,video]);
 const grupo=c.tarjetasPiezas(Object.entries(c.PZ).map(([id,p])=>({...p,_id:id})));
 assert.match(grupo,/1 foto · 1 video/);n++;console.log('OK archivos de dos ejemplares y fotos compartidas sin duplicados');
 const emit=(path,v)=>listeners[path]({val:()=>structuredClone(v)});
 emit('.info/connected',true);emit('inventario_patio/_ts',100);emit('media_modelo',{});assert(!els.app.innerHTML.includes('disponibles para venta'));n++;
 emit('catalogo_disponible',S.construir(base));
 emit('fichas_publicas',{fantasma:{familia:'transmisiones',titulo:'FANTASMA',precioWeb:12345},a:{media:[],precioWeb:44444}});
 assert(els.app.innerHTML.includes('1 disponible'));assert(!els.app.innerHTML.includes('12345'));c.location.hash='#transmisiones';c.pintar();assert(els.app.innerHTML.includes('1 piezas disponibles'));assert(!els.app.innerHTML.match(/FANTASMA|44444|Ya se vendió|gris/));n++;console.log('OK portada y lista misma existencia sin fichas huérfanas/precios');
 els['buscar-pieza'].value='RTLO';c.pintar();assert.match(els.app.innerHTML,/1 pieza disponible/);els['buscar-pieza'].value='';
 emit('inventario_patio/_ts',101);assert.match(els.app.innerHTML,/comprobando/);
 emit('catalogo_disponible',S.construir(inv([],101)));assert(els.app.innerHTML.includes('no tenemos piezas disponibles'));n++;
 emit('catalogo_disponible',{version:2,total:100,revision:102,piezas:{}});assert(els.app.innerHTML.includes('comprobando la disponibilidad'));c.pintar();assert(els.app.innerHTML.includes('comprobando la disponibilidad'));n++;
 emit('.info/connected',false);assert(els.app.innerHTML.includes('comprobando la disponibilidad'));n++;
 // Cabinas are quoted individually even when the stock title used to be identical.
 const cab=(id)=>({id,familia:'cabinas',extras:{}});
 emit('.info/connected',true);emit('inventario_patio/_ts',102);
 const cabinas=S.construir(inv([cab('int'),cab('pete')],102));
 emit('catalogo_disponible',{...cabinas,detalles:{revision:102,porPieza:{
  int:{marca:'International',modelo:'ProStar',anio:'2010',configuracion:'Day Cab'},
  pete:{marca:'Peterbilt',anio:'2012'}
 }}});
 c.location.hash='#cabinas';c.pintar();
 assert.match(els.app.innerHTML,/Cabina International ProStar 2010/);
 assert.match(els.app.innerHTML,/Cabina Peterbilt 2012/);
 assert.match(els.app.innerHTML,/Day Cab/);
 assert.equal((els.app.innerHTML.match(/Cotizar por WhatsApp/g)||[]).length,2);
 assert.match(els.app.innerHTML,/pieza%3Dint%23cabinas/);
 assert.match(els.app.innerHTML,/pieza%3Dpete%23cabinas/);
 els['buscar-pieza'].value='ProStar 2010'; c.pintar();
 assert.match(els.app.innerHTML,/1 pieza disponible/);
 assert.doesNotMatch(els.app.innerHTML,/Cabina Peterbilt/);
 els['buscar-pieza'].value=''; c.piezaSolicitada='pete'; c.pintar();
 assert.match(els.app.innerHTML,/Cabina Peterbilt/);
 assert.doesNotMatch(els.app.innerHTML,/Cabina International/);
 for (const id of ['vendida','constructor','__proto__']){
  c.piezaSolicitada=id; c.pintar();
  assert.match(els.app.innerHTML,/ya no aparece disponible/);
 }
 const descripcionPrivada=c.descripcionDe({familia:'cabinas',titulo:'Cabina: 5295',_id:'pete'});
 assert.equal(descripcionPrivada.nombre,'Cabina Peterbilt 2012');
 n++;console.log('OK cotizaciones individuales con ficha y búsqueda por año');
 // The current inventory client reads the projection and revision; it never publishes stock.
 const index=fs.readFileSync(require('path').join(__dirname,'../index.html'),'utf8');
 const start=index.indexOf('var _catalogoConectado='),end=index.indexOf('function escucharFichasPublicas',start);
 const el={textContent:''}, reads=[];
 let revision=100,offline=false;
 const pc={CatalogoStock:S,document:{getElementById:()=>el},setTimeout:()=>1,clearTimeout(){},
   firebase:{database:()=>({ref:path=>({get:async()=>{
     reads.push(path);
     if(offline)throw Error('sin lectura');
     const value={'inventario_patio/_ts':revision,catalogo_disponible:S.construir(base)};
     assert(Object.hasOwn(value,path));return {val:()=>value[path]};
   }})})}};
 vm.createContext(pc);vm.runInContext(index.slice(start,end),pc);pc._catalogoConectado=true;
 await pc.actualizarCatalogoDisponible();assert.match(el.textContent,/1 piezas disponibles/);assert.deepEqual(reads,['inventario_patio/_ts','catalogo_disponible']);n++;
 revision=101;await pc.actualizarCatalogoDisponible();assert.match(el.textContent,/pendientes de confirmar/);n++;
 offline=true;await pc.actualizarCatalogoDisponible();assert.match(el.textContent,/pendientes de confirmar/);n++;
 console.log(`${n} pruebas de catálogo aprobadas.`);
})().catch(e=>{console.error(e);process.exit(1)});
