import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Stock from '../catalogo-stock.js';

const sitio = 'https://fotonas.tractopartes.com';
const tienda = 'https://tractopartes.com';
const base = '/piezas/';
const negocio = 'Tractopartes Magaña';
const telefono = '528121529279';
const firebase = 'https://inventario-julio-26-default-rtdb.firebaseio.com';
const vehiculos = new Set(['cabinas', 'cortes', 'chasis', 'cofres', 'puertas', 'complementos', 'radiadores']);
const familias = new Map(Stock.familias.map(f => [f.id, f]));
const campos = {
  marca:'Marca', modelo:'Modelo', anio:'Año', configuracion:'Configuración', tipo:'Tipo',
  motor:'Motor', hp:'Potencia', cpl:'CPL', terminacion:'Terminación', paso:'Paso',
  capacidad:'Capacidad', marcaEje:'Marca del eje', suspension:'Suspensión', condicion:'Condición',
};

function texto(valor) {
  if (typeof valor !== 'string' && !Number.isFinite(valor)) return '';
  const dato = String(valor).trim().replace(/\s+/g, ' ');
  if (!dato || dato.length > 105 || /[<>@]|https?:|\b[A-HJ-NPR-Z0-9]{17}\b|\b\d{10,}\b|\b(?:VIN|folio|serie de motor|falta dato|sin dato|n\/a)\b/i.test(dato)) return '';
  return dato.replace(/\bfreigthliner\b/gi,'Freightliner')
    .replace(/\bday\s*cab\b/gi,'Day Cab').replace(/\b(?:lbs|libras)\b/gi,'lb');
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const norm = s => String(s).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = s => norm(s).replace(/ /g, '-').slice(0, 86).replace(/-$/, '');
const contiene = (a, b) => (' ' + norm(a) + ' ').includes(' ' + norm(b) + ' ');
const orden = new Intl.Collator('es-MX', {numeric:true, sensitivity:'base'});

function detalle(pieza, entrada) {
  const d = Object.fromEntries(Object.keys(campos).map(key=>[key,texto(entrada?.[key])]));
  d.marca ||= texto(pieza.marca) || (pieza.familia==='diferenciales' ? d.marcaEje : '');
  d.motor ||= texto(pieza.motor);
  d.paso ||= texto(pieza.paso);
  d.terminacion ||= texto(pieza.terminacion);
  if (d.anio && !/^(19[2-9]\d|20[0-4]\d)$/.test(d.anio)) d.anio='';
  if (/^\d{1,5}$/.test(d.modelo)) d.modelo='';
  if (d.hp && /^\d+(\.\d+)?$/.test(d.hp)) d.hp += ' HP';
  if (d.capacidad && /^\d[\d,. ]*$/.test(d.capacidad)) d.capacidad += ' lb';
  return d;
}

function nombre(familia, pieza, d) {
  let modelo = texto(pieza.titulo.split(':').slice(1).join(':'));
  if (/^\d{1,5}$/.test(modelo)) modelo='';
  modelo = (vehiculos.has(familia.id) ? d.modelo || modelo : modelo || d.modelo)
    .replace(/([A-Z0-9])(con|sin)([A-Z0-9])/g,'$1 $2 $3');
  if (contiene(modelo, familia.sing) && norm(modelo).startsWith(norm(familia.sing)+' ')) {
    modelo = modelo.split(/\s+/).slice(familia.sing.split(' ').length).join(' ');
  }
  if (norm(modelo) === norm(familia.sing)) modelo = '';
  const marca = d.marca || (familia.id==='diferenciales' && /\bRockwell\b/i.test(modelo) ? 'Rockwell' : '');
  if (familia.id==='diferenciales' && marca && /^[a-zA-Z]+$/.test(marca)) {
    modelo = modelo.replace(new RegExp('\\b'+marca+'\\b','i'),'').replace(/\s+/g,' ').trim();
  }
  const partes = [];
  for (const valor of [familia.id==='otros' && modelo ? '' : familia.sing,
    marca && !contiene(modelo, marca) ? marca : '', modelo,
    d.motor, d.anio, d.configuracion, d.tipo, d.hp, d.paso && 'Paso '+d.paso, d.capacidad, d.cpl && 'CPL '+d.cpl, d.terminacion && 'Terminación '+d.terminacion]) {
    if (valor && !contiene(partes.join(' '), valor) &&
        !(valor===('Paso '+d.paso) && d.paso && contiene(partes.join(' '),d.paso))) partes.push(valor);
  }
  return partes.join(' ');
}
function foto(ficha, pieza) {
  if (!ficha || ficha.web !== true || ficha.familia !== pieza.familia || ficha.titulo !== pieza.titulo) return '';
  for (const m of Array.isArray(ficha.media) ? ficha.media : []) {
    if (!m || m.t === 'video') continue;
    for (const url of [m.web,m.hd,m.mini]) {
      try {
        const u = new URL(url);
        if (u.protocol==='https:' && u.hostname==='firebasestorage.googleapis.com' &&
            ['/v0/b/inventario-julio-26.appspot.com/o/','/v0/b/inventario-julio-26.firebasestorage.app/o/'].some(p=>u.pathname.startsWith(p))) {
          u.search = '?alt=media';
          u.hash = '';
          return u.href;
        }
      } catch {}
    }
  }
  return '';
}

export function agrupar(stock, fichas) {
  if (!Stock.valido(stock) || (stock.detalles && stock.detalles.revision !== stock.revision) ||
      (stock.total > 0 && (!stock.detalles?.porPieza || !fichas || typeof fichas !== 'object' || Array.isArray(fichas)))) {
    throw Error('El patio no tiene una revisión pública completa.');
  }
  const grupos = new Map();
  for (const [id, pieza] of Object.entries(stock.piezas || {}).sort(([a],[b])=>a.localeCompare(b))) {
    if (!/^[a-z0-9_-]{1,120}$/i.test(id)) throw Error('Hay un identificador público inesperado.');
    const familia = familias.get(pieza.familia);
    // La tienda excluye Fundas; los demás grupos respetan la proyección del patio.
    if (familia.id === 'fundas') continue;
    const datos = detalle(pieza, stock.detalles.porPieza[id]);
    const titulo = nombre(familia, pieza, datos);
    // Las unidades sin identificación quedan cubiertas por su familia.
    if (norm(titulo) === norm(familia.sing)) continue;
    const clave = JSON.stringify([familia.id, norm(titulo)]);
    const hash = createHash('sha256').update(clave).digest('hex').slice(0,12);
    const ruta = base+slug(familia.id)+'/'+slug(titulo)+'-'+hash+'/';
    const imagen = foto(fichas[id], pieza);
    const grupo = grupos.get(clave) || {familia,titulo,ruta,unidad:id,imagen:'',especificaciones:new Map(),unidades:0};
    grupo.unidades++;
    for (const [campo, valor] of Object.entries(datos)) {
      if (!valor) continue;
      if (!grupo.especificaciones.has(campo)) grupo.especificaciones.set(campo,new Map());
      grupo.especificaciones.get(campo).set(norm(valor),valor);
    }
    if (!grupo.imagen && imagen) {
      grupo.imagen=imagen;
      grupo.unidad=id;
    }
    grupos.set(clave,grupo);
  }
  return [...grupos.values()].map(({especificaciones,...grupo})=>({...grupo,
    specs:Object.keys(campos).filter(k=>especificaciones.has(k)).map(k=>[k,[...especificaciones.get(k).values()].sort(orden.compare).join(' · ')])
  })).sort((a,b)=>orden.compare(a.titulo,b.titulo) || a.ruta.localeCompare(b.ruta));
}

function wa(mensaje) {
  const u = new URL('https://wa.me/'+telefono);
  u.searchParams.set('text',mensaje);
  return u.href;
}
function enlacesJerarquia(partes) {
  return '<nav aria-label="Ubicación" class="ruta">'+partes.map(([nombre,url])=>
    '<a href="'+esc(url)+'">'+esc(nombre)+'</a>').join(' <span aria-hidden="true">/</span> ')+'</nav>';
}
function jsonLd(data) {
  return '<script type="application/ld+json">'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>';
}
function layout({titulo, descripcion, ruta, cuerpo, imagen='', datos, medir=false}) {
  const url = sitio+ruta;
  return `<!doctype html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${esc(url)}">
${imagen ? '<meta property="og:image" content="'+esc(imagen)+'">' : ''}
<link rel="stylesheet" href="/web/piezas-seo.css">
${datos ? jsonLd(datos) : ''}
${medir ? '<script defer src="/web/cotizaciones.js?v=20261210"></script>' : ''}
</head>
<body>
<header class="encabezado"><a href="${tienda}/">${negocio}</a><a href="${base}">Catálogo de piezas</a></header>
<main>${cuerpo}</main>
<footer><a href="${tienda}/contacto">Contacto y ubicación</a><span>Ing. Francisco Beltrán 3163, Monterrey, Nuevo León</span></footer>
</body>
</html>\n`;
}

function ficha(g, relacionados) {
  const {familia,titulo,ruta,specs,imagen,unidad}=g;
  const famRuta=base+slug(familia.id)+'/';
  const catalogo=sitio+'/catalogo.html?pieza='+encodeURIComponent(unidad)+'#'+encodeURIComponent(familia.id);
  const descripcion=`${titulo} en Monterrey. Consulta disponibilidad y cotiza por WhatsApp con ${negocio}. Envíos a todo México.`;
  const mensaje=`Hola, quiero cotizar ${titulo}.${imagen?'':' ¿Me pueden mandar fotos?'}\n${sitio+ruta}\n\nOrigen: página web de Tractopartes Magaña`;
  const jerarquia=[['Catálogo',sitio+base],[familia.nombre,sitio+famRuta],[titulo,sitio+ruta]];
  return layout({titulo:titulo+' en Monterrey | '+negocio, descripcion, ruta, imagen, medir:true,
    datos:{'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:jerarquia.map(([name,item],i)=>
      ({'@type':'ListItem',position:i+1,name,item}))},
    cuerpo:enlacesJerarquia(jerarquia.slice(0,-1))+`<article class="ficha">
${imagen ? '<figure><img src="'+esc(imagen)+'" alt="'+esc(titulo)+'" fetchpriority="high">'+(g.unidades>1?'<figcaption>Foto de un ejemplar</figcaption>':'')+'</figure>' : ''}
<div><h1>${esc(titulo)}</h1>
${g.unidades>1?'<p>Especificaciones registradas para este modelo.</p>':''}
${specs.length?'<dl>'+specs.map(([k,v])=>'<div><dt>'+esc(campos[k])+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>':''}
<p>Consulta disponibilidad en Monterrey. Hacemos envíos a todo México.</p>
<div class="acciones">
<a class="cotizar" href="${esc(wa(mensaje))}" rel="nofollow" data-cotizacion-nombre="${esc(titulo)}">Cotizar por WhatsApp</a>
<a href="${esc(catalogo)}">Ver en el catálogo en vivo</a>
</div></div></article>
${relacionados.length?'<section><h2>Más en '+esc(familia.nombre)+'</h2><ul class="lista">'+relacionados.map(g=>'<li><a href="'+esc(g.ruta)+'">'+esc(g.titulo)+'</a></li>').join('')+'</ul></section>':''}`});
}

export function generar(stock, fichas) {
  const grupos=agrupar(stock,fichas);
  const archivos = new Map();
  const urls=[sitio+base];
  const porFamilia=Stock.familias.map(f=>({f,grupos:grupos.filter(g=>g.familia===f)})).filter(r=>r.grupos.length);
  const add=(ruta,contenido)=>archivos.set(ruta.slice(1)+'index.html',contenido);
  const lista=items=>'<ul class="lista">'+items.map(([n,u])=>'<li><a href="'+esc(u)+'">'+esc(n)+'</a></li>').join('')+'</ul>';
  add(base,layout({titulo:'Tractopartes y refacciones para tráiler en Monterrey | Magaña',
    descripcion:'Encuentra motores diésel, diferenciales, cofres, turbos y otras refacciones para tractocamión. Cotiza por WhatsApp en Monterrey, con envíos a todo México.',
    ruta:base, datos:{'@context':'https://schema.org','@type':'AutoPartsStore',name:negocio,
      url:tienda+'/',telephone:'+52 81 2152 9279',address:{'@type':'PostalAddress',streetAddress:'Ing. Francisco Beltrán 3163, Argentina',
        addressLocality:'Monterrey',addressRegion:'Nuevo León',postalCode:'64550',addressCountry:'MX'}},
    cuerpo:`<h1>Tractopartes y refacciones para tráiler en Monterrey</h1>
<p>Explora por tipo de pieza, revisa las especificaciones y cotiza por WhatsApp. Hacemos envíos a todo México.</p>
${lista(porFamilia.map(({f})=>[f.nombre,base+slug(f.id)+'/']))}
<p><a href="${sitio}/catalogo.html">Ver existencias de hoy en el catálogo</a></p>`}));
  for (const {f,grupos:items} of porFamilia) {
    const ruta=base+slug(f.id)+'/';
    urls.push(sitio+ruta);
    add(ruta,layout({titulo:f.nombre+' para tractocamión en Monterrey | Magaña',
      descripcion:`${f.nombre} para tráiler y tractocamión en Monterrey. Compara modelos y especificaciones y cotiza con ${negocio} por WhatsApp.`, ruta,
      cuerpo:enlacesJerarquia([['Catálogo',base]])+'<h1>'+esc(f.nombre)+' en Monterrey</h1>'+
        '<p><a href="'+sitio+'/catalogo.html#'+encodeURIComponent(f.id)+'">Consultar existencias en vivo</a></p>'+
        lista(items.map(g=>[g.titulo,g.ruta]))}));
    for(const [i,g] of items.entries()) {
      urls.push(sitio+g.ruta);
      const relacionados=items.slice(Math.max(0,i-3),i+4).filter(otro=>otro!==g);
      add(g.ruta,ficha(g,relacionados));
    }
  }
  if (urls.length !== archivos.size || new Set(urls).size !== urls.length) throw Error('Rutas de catálogo duplicadas.');
  archivos.set('sitemap-piezas.xml','<?xml version="1.0" encoding="UTF-8"?>\n'
    +'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    +urls.map(url=>'  <url><loc>'+esc(url)+'</loc></url>').join('\n')+'\n</urlset>\n');
  return {archivos,grupos,porFamilia,urls};
}

async function leer(ruta) {
  const r=await fetch(firebase+'/'+ruta+'.json',{signal:AbortSignal.timeout(12000)});
  if (!r.ok) throw Error('Lectura pública '+ruta+': HTTP '+r.status);
  return r.json();
}
async function corte() {
  for(let intento=0;intento<3;intento++) {
    const [stock,fichas] = await Promise.all([leer('catalogo_disponible'),leer('fichas_publicas')]);
    const revision = await leer('inventario_patio/_ts');
    if (stock?.revision === revision && (stock.total === 0 || stock.detalles?.revision === revision)) return {stock,fichas};
  }
  throw Error('El catálogo sigue actualizándose. Se conserva el corte anterior.');
}

async function aplicar(raiz, archivos) {
  async function retirar(dir) {
    const ruta = join(raiz,dir);
    const entradas=await readdir(ruta,{withFileTypes:true}).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
    for (const e of entradas) {
      const sub=dir+'/'+e.name;
      if (e.isDirectory()) await retirar(sub);
      else if (e.isFile() && e.name==='index.html' && !archivos.has(sub)) await rm(join(raiz,sub));
    }
  }
  for (const [ruta,contenido] of archivos) {
    const p=join(raiz,ruta);
    await mkdir(dirname(p),{recursive:true});
    const anterior=await readFile(p,'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;});
    if (anterior!==contenido) await writeFile(p,contenido);
  }
  await retirar('piezas');
}
async function main(){
  const raiz = fileURLToPath(new URL('..',import.meta.url));
  const {stock,fichas}=await corte();
  const {archivos,grupos,porFamilia}=generar(stock,fichas);
  await aplicar(raiz,archivos);
  console.log(JSON.stringify({unidades:stock.total,unidadesIdentificadas:grupos.reduce((n,g)=>n+g.unidades,0),revision:stock.revision,modelos:grupos.length,familias:porFamilia.length,
    ejemplos:grupos.filter(g=>/rockwell|cofre freightliner|cummins l10/i.test(g.titulo)).slice(0,8).map(g=>({titulo:g.titulo,ruta:g.ruta}))}));
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) await main();
