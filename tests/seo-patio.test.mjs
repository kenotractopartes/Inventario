import test from 'node:test';
import assert from 'node:assert/strict';
import {agrupar,generar} from '../tools/generar-piezas-seo.mjs';

const ficha=(familia,titulo)=>({familia,titulo,motor:'',marca:'',terminacion:'',paso:'',modelKey:''});
const piezas={
  pza_1:ficha('diferenciales','Diferencial: 11/37 Rockwell Delantero 42000 lbs'),
  pza_2:ficha('diferenciales','Diferencial: 11/37 Rockwell Delantero 42000 lb'),
  pza_3:ficha('diferenciales','Diferencial: 11/41 Rockwell Delantero 42000 lbs'),
  gcsv_old:ficha('cabinas','Cabina'),
  pza_5:ficha('cofres','Cofre: Freigthliner Coronado 2014'),
  pza_6:ficha('cabinas','Cabina: 4343'),
  pza_7:ficha('fundas','Funda: X'),
};
const stock={version:2,revision:36,total:Object.keys(piezas).length,piezas,detalles:{revision:36,porPieza:{
  pza_1:{marcaEje:'Rockwell',paso:'11/37',capacidad:'42000'},
  pza_2:{marcaEje:'Rockwell',paso:'11/37',capacidad:'42000',condicion:'Usado'},
  pza_3:{marcaEje:'Rockwell',paso:'11/41',capacidad:'42000'},
  gcsv_old:{marca:'International',modelo:'Prostar',anio:'2010',configuracion:'DAYCAB'},
  pza_5:{modelo:'Freigthliner Coronado 2014',vin:'SENSIBLE',paso:'https://privado.example/',condicion:'3HSCTAPR6DN123456'},
}}};
const actual={web:true,familia:'cofres',titulo:piezas.pza_5.titulo,media:[
  {web:'https://otro.example/foto.jpeg'}, {t:'video',web:'https://firebasestorage.googleapis.com/v0/b/inventario-julio-26.firebasestorage.app/o/clip.mp4'},
  {web:'https://firebasestorage.googleapis.com/v0/b/inventario-julio-26.firebasestorage.app/o/foto.jpeg?token=PRUEBA&alt=media'}
]};
const fichas={pza_5:actual};

test('preserva variantes técnicas y agrupa los ejemplares intercambiables',()=>{
  const g=agrupar(stock,fichas);
  assert.equal(g.length,4);
  const diferenciales=g.filter(g=>g.familia.id==='diferenciales');
  assert.equal(diferenciales.length,2);
  assert.equal(diferenciales[0].titulo,'Diferencial Rockwell 11/37 Delantero 42000 lb');
  assert.equal(diferenciales[0].unidades,2);
  assert.match(g.find(g=>g.familia.id==='cabinas').titulo,/International Prostar 2010 Day Cab/);
  const una={...piezas};
  delete una.pza_1;
  assert.equal(agrupar({...stock,piezas:una,total:6},fichas).find(g=>g.titulo.includes('11/37')).ruta,diferenciales[0].ruta);
});

test('genera HTML con enlaces, canonical y sitemap sin publicar datos de entrada ajenos',()=>{
  const {archivos,grupos,urls} = generar(stock,fichas);
  const cofre=grupos.find(g=>g.familia.id==='cofres');
  const pagina=archivos.get(cofre.ruta.slice(1)+'index.html');
  assert.match(pagina,/<h1>Cofre Freightliner Coronado 2014<\/h1>/);
  assert.match(pagina,/foto\.jpeg\?alt=media/);
  assert.match(pagina,/rel="canonical" href="https:\/\/fotonas\.tractopartes\.com\/piezas\//);
  assert.match(pagina,/data-cotizacion-nombre="Cofre Freightliner Coronado 2014"/);
  assert.match(pagina,/cotizaciones-fichas\.js/);
  assert.match(pagina,/Origen%3A\+p%C3%A1gina\+web/);
  assert.doesNotMatch(pagina,/SENSIBLE|PRUEBA|3HSCTAPR6DN123456|otro\.example|privado\.example/);
  assert.equal([...archivos.get('sitemap-piezas.xml').matchAll(/<loc>/g)].length,urls.length);
  assert.equal(new Set(urls).size,urls.length);
  for (const url of urls) assert(archivos.has(new URL(url).pathname.slice(1)+'index.html'));
  assert(archivos.get('piezas/index.html').includes('AutoPartsStore'));
});

test('rechaza datos sin revisión coincidente y fotos de fichas desactualizadas',()=>{
  assert.throws(()=>generar({...stock,revision:37},fichas),/revisión/);
  const resultado=agrupar(stock,{pza_5:{...actual,titulo:'Anterior'}});
  assert(!resultado.find(g=>g.familia.id==='cofres').imagen);
});

test('distingue el motor compatible y el tipo de pieza en el nombre para cotizar',()=>{
  const piezas={
    fan_1:ficha('fanclutches','Fanclutch: Kenworth'),
    fan_2:ficha('fanclutches','Fanclutch: Kenworth'),
    arnes_1:ficha('arneses','Arnés: ISX'),
    arnes_2:ficha('arneses','Arnés: ISX'),
  };
  const detalles={revision:36,porPieza:{
    fan_1:{motor:'C15'}, fan_2:{motor:'ISX'},
    arnes_1:{tipo:'de motor'}, arnes_2:{tipo:'de unidad'},
  }};
  const grupos=agrupar({...stock,piezas,total:4,detalles},{});
  assert.deepEqual(grupos.map(g=>g.titulo),['Arnés ISX de motor','Arnés ISX de unidad','Fanclutch Kenworth C15','Fanclutch Kenworth ISX']);
});

test('elimina del mapa las piezas retiradas cuando el inventario confirmado queda vacío',()=>{
  const {archivos,urls}=generar({version:2,total:0,revision:37,detalles:{revision:37}},null);
  assert.deepEqual([...archivos.keys()],['piezas/index.html','sitemap-piezas.xml']);
  assert.deepEqual(urls,['https://fotonas.tractopartes.com/piezas/']);
});

test('publica la galería del modelo coincidente con leyenda y sin tokens',()=>{
  const modelKey='inyectores::c15::cat';
  const pieza={...ficha('inyectores','Inyector C15'),modelKey};
  const s={...stock,piezas:{...piezas,pza_5:pieza}};
  const pub={...pieza,web:true};
  const m={[modelKey]:{media:actual.media}};
  const {archivos,grupos}=generar(s,{pza_5:pub},m);
  const g=grupos.find(x=>x.deModelo);
  assert.equal(g.fotos.length,1);
  assert.match(archivos.get(g.ruta.slice(1)+'index.html'),/Foto de referencia del modelo/);
  assert.match(archivos.get('sitemap-piezas.xml'),/foto\.jpeg/);
  assert.doesNotMatch([...archivos.values()].join(''),/PRUEBA/);
  for(const x of [{web:false},{modelKey:'otro'},{titulo:'anterior'},{familia:'otra'}]){
    assert(!agrupar(s,{pza_5:{...pub,...x}},m).some(g=>g.imagen));
  }
  assert(!agrupar(s,{pza_5:pub},m,new Set()).some(g=>g.imagen));
  assert(!agrupar(s,{pza_5:{...pub,media:actual.media}},m).some(g=>g.deModelo));
});

test('separa referencias públicas sin duplicar ejemplares y conserva navegación anterior',()=>{
  const arbol=(n,motor='')=>({...ficha('arboles','Árbol de Levas: '+n),motor});
  const piezas={a:arbol('051'),b:arbol('051'),c:arbol('051','ISX870'),d:arbol('432','ISX870'),
    e:ficha('ciguenales','Cigüeñal: 3301'), f:ficha('cabinas','Cabina: 4343'),
    g:ficha('cabinas','Cabina'),h:ficha('cabinas','Cabina'),i:ficha('fundas','Funda: X')};
  const corte={...stock,piezas,total:9,detalles:{revision:36,porPieza:{
    g:{marca:'International',modelo:'8600'},h:{marca:'International',modelo:'9200'}
  }}};
  const {grupos,archivos,cobertura,urls}=generar(corte,{});
  assert.deepEqual(cobertura,{total:9,representadas:7,excluidas:1,sinReferencia:1});
  assert.equal(grupos.length,6);
  assert.equal(grupos.find(g=>g.titulo==='Árbol de Levas Terminación 051').unidades,2);
  assert.ok(grupos.some(g=>g.titulo==='Cigüeñal 3301'));
  assert.ok(![...archivos.values()].join('').includes('4343'));
  const enlaces=[...archivos].filter(([,html])=>html.includes('data-referencias'));
  assert.equal(enlaces.length,2);
  for(const [ruta,html] of enlaces){
    assert.match(html,/name="robots" content="noindex"/);
    assert.ok(!urls.some(u=>u.endsWith(ruta.replace('index.html',''))));
    const opciones=grupos.filter(g=>html.includes('href="'+g.ruta+'"'));
    assert.equal(opciones.length,2);
    assert.deepEqual(opciones.map(g=>g.titulo.split(' ').pop()).sort(),
      ruta.includes('cabinas')?['8600','9200']:['051','432']);
  }
});
