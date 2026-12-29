import {firma, consejo, comercial, limpiarTitulo} from './mejoras-patio.mjs';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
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
  if (!ficha || ficha.desarmado || ficha.vendida || ficha.apartada || ficha.web !== true || ficha.familia !== pieza.familia || ficha.titulo !== pieza.titulo) return '';
  for (const m of Array.isArray(ficha.media) ? ficha.media : []) {
    if (!m || m.t === 'video') continue;
    for (const url of [m.web,m.hd,m.mini]) {
      try {
        const u = new URL(url);
        if (!u.username && !u.password && !u.port && u.protocol==='https:' && u.hostname==='firebasestorage.googleapis.com' &&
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

function rutaFicha(familia,titulo) {
  const clave = JSON.stringify([familia.id, norm(titulo)]);
  const hash = createHash('sha256').update(clave).digest('hex').slice(0,12);
  return base+slug(familia.id)+'/'+slug(titulo)+'-'+hash+'/';
}

// Solo campos de la proyección pública con significado técnico conocido.
// El título numérico de una cabina puede ser una clave interna.
function identificar(pieza,entrada,datos) {
  const codigo=texto(pieza.titulo.split(':').slice(1).join(':'));
  if (/^\d{3,5}$/.test(codigo)) {
    if (pieza.familia==='arboles') datos.terminacion ||= codigo;
    if (pieza.familia==='ciguenales') datos.modelo ||= codigo;
  }
  const modelo=texto(entrada?.modelo);
  if (pieza.familia==='cabinas' && datos.marca && /^\d{4}$/.test(modelo)) datos.modelo=modelo;
}

export function agrupar(stock, fichas, modelos={}, validas=null, anteriores=new Map(), candidatas=null) {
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
    const anterior = nombre(familia, pieza, datos);
    identificar(pieza,stock.detalles.porPieza[id],datos);
    const titulo = nombre(familia, pieza, datos);
    // Las unidades sin identificación quedan cubiertas por su familia.
    if (norm(titulo) === norm(familia.sing)) continue;
    const ruta = rutaFicha(familia,titulo);
    const clave = ruta;
    if (anterior!==titulo && norm(anterior)!==norm(familia.sing)) {
      const vieja=rutaFicha(familia,anterior);
      if (!anteriores.has(vieja)) anteriores.set(vieja,{anterior,opciones:new Map()});
      anteriores.get(vieja).opciones.set(ruta,titulo);
    }
    const ficha=fichas[id];
    // No inferir modelos por nombre. Se exige la misma clave en las dos proyecciones públicas.
    const key=pieza.modelKey;
    const comun=typeof key==='string' && key.startsWith(pieza.familia+'::') && key===ficha?.modelKey
      && Object.hasOwn(modelos,key) ? modelos[key]?.media : null;
    const lista=media=>[...new Set((Array.isArray(media)?media:[])
      .map(m=>foto({...ficha,media:[m]},pieza)).filter(url=>url && (!validas || validas.has(url))))].slice(0,8);
    const propias=lista(ficha?.media);
    const deModelo=!propias.length;
    const imagenes=deModelo?lista(comun):propias;
    if(candidatas) for(const url of [...propias,...lista(comun)]) candidatas.add(url);
    const imagen=imagenes[0];
    const grupo = grupos.get(clave) || {familia,titulo,ruta,unidad:id,imagen:'',especificaciones:new Map(),unidades:0};
    grupo.unidades++;
    if(ficha?.web===true && !ficha.vendida && !ficha.apartada && !ficha.desarmado &&
      ficha.titulo===pieza.titulo && ficha.familia===pieza.familia && Number.isFinite(ficha.precioWeb) && ficha.precioWeb>0)
      (grupo.cotizables ||= []).push(id);
    (grupo.verificar ||= []).push([id,firma(pieza,stock.detalles.porPieza[id])]);
    for (const [campo, valor] of Object.entries(datos)) {
      if (!valor) continue;
      if (!grupo.especificaciones.has(campo)) grupo.especificaciones.set(campo,new Map());
      grupo.especificaciones.get(campo).set(norm(valor),valor);
    }
    if (imagen && (!grupo.imagen || (grupo.deModelo && !deModelo) || (grupo.deModelo===deModelo && imagenes.length>grupo.fotos.length))) {
      grupo.deModelo=deModelo;
      grupo.imagen=imagen; grupo.fotos=imagenes;
      grupo.unidad=id;
    }
    if(!grupo.imagen && grupo.cotizables?.length) grupo.unidad=grupo.cotizables[0];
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
const referencias = {
 "Mancuernas": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69c56b1de249816f22143038.png",
 "Compresores": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69ab07687bdf3816e9a317cc.png",
 "Chasis": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69d7d9fa9c84d38e9e7afa6b.png",
 "Turbos": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69ab08a5c728185628ae4933.png",
 "Inyectores": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69c55ca49619ac6fa0885921.png",
 "Fanclutches": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69ab08198f1e97cb17f6f0d2.png",
 "Diferenciales": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69aaf8a4c728180079ab3a17.png",
 "Campanas de Motor": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69c55ca452ad3b7cfdd5781d.png",
 "Cigüeñales": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69ab07e37bdf380215a32aac.png",
 "Transmisiones": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69ab156236702f18d51f170d.png",
 "Cabezas de Motor": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69ab08d5b003fafda1ee04df.png",
 "Cabinas": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69a8d10f6fa65864dbceb731.png",
 "Árboles de Levas": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69aaf27b6805aabeeab63f11.png",
 "Motores": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69a8d10fb003fa478b9b4d9d.png",
 "Cofres": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69d41f423b2aa54fd7c88246.png",
 "Quinta Rueda": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69a8d10f36702fbd83caf1a2.png",
 "Otros": "https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/69e270141c1a09bb0188c2fb.png"
};
const variante=t=>t.replace(/([a-z])([0-9])/gi,'$1 $2');
const rotulo=g=>[g.titulo,new Map(g.specs).get('condicion')].filter(Boolean).join(' · ');
const buscadorBase="const el=s=>document.querySelector(s),input=el('input'),out=el('#results'),dialog=el('dialog'),btn=el('figure button');\nfunction norm(s){return s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')}\ninput.oninput=()=>{const tokens=input.value.trim().split(/\\s+/).map(norm).filter(Boolean);out.hidden=!tokens.length;out.replaceChildren();if(out.hidden)return;for(const [title,file,detail] of data){const text=norm(title+detail);if(tokens.every(x=>text.includes(x))){const link=document.createElement('a');link.textContent=title;link.href=file;out.append(link)}}if(!out.childElementCount)out.textContent='Prueba con otra marca o modelo.'};\nel('form').onsubmit=e=>{e.preventDefault();if(!out.hidden)out.querySelector('a')?.click()};document.onclick=e=>{if(!e.target.closest('form'))out.hidden=true};document.onkeydown=e=>{if(e.key==='Escape')out.hidden=true};\nif(btn){btn.onclick=()=>{el('dialog img').alt=el('figure img').alt;el('dialog img').src=el('figure img').src;el('dialog figcaption').textContent=el('figure figcaption').textContent;dialog.showModal()};el('dialog button').onclick=()=>dialog.close()}\n\n";
const buscador=buscadorBase.trimEnd()+`
;{
 const filtro=document.querySelector('[data-filtro]');
 if(filtro) filtro.oninput=()=>{
  const q=filtro.value.trim().split(/ +/).map(norm);
  let n=0;
  for(const li of document.querySelectorAll('.opciones li')){
    li.hidden=!q.every(t=>norm(li.querySelector('strong').textContent).includes(t));
    if(!li.hidden)n++;
  }
  document.querySelector('output').textContent=n?n+' opciones':'Sin resultados. Prueba otra referencia.';
 };
}
`+'\n'+`;if(typeof document!=='undefined'&&document.createElement){
 const js=document.createElement('script')
 js.src='https://fotonas.tractopartes.com/web/solicitar-movil.js'
 document.head.appendChild(js)
}
`;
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
<link rel="icon" type="image/png" sizes="192x192" href="/web/magana.png">
<link rel="stylesheet" href="/web/catalogo-nacional.css">
<script defer src="/piezas/buscar.js"></script>
${datos ? jsonLd(datos) : ''}
${medir ? '<script defer src="/web/estado-patio.js"></script><script defer src="/web/cotizaciones-fichas.js"></script>' : ''}
</head>
<body>
<aside><div class="wrap bar"><span>Monterrey, Nuevo León</span><a href="/piezas/envios/">Envíos a todo México →</a></div></aside>
<header><div class="wrap"><a href="/piezas/"><img src="/web/logo-magana.png" alt="Tractopartes Magaña"></a>
<form role="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg><input type="search" aria-label="Buscar refacción" placeholder="Buscar pieza, marca o modelo" autocomplete="off"><div id="results" hidden></div></form>
<a class="flex" href="/catalogo.html">Catálogo en vivo ↗</a></div></header>
<main class="wrap">${cuerpo}<p><a href="/piezas/modelos/">Marcas y modelos →</a></p></main>
<footer><div class="bar wrap"><a href="${tienda}/contacto">Ing. Francisco Beltrán 3163, Monterrey, Nuevo León ↗</a><span>Tractopartes Magaña S.A. de C.V.</span></div></footer>
<dialog><button>Cerrar ✕</button><img alt=""><figcaption></figcaption></dialog>
</body>
</html>\n`;
}

function ficha(g, relacionados) {
  const {familia,ruta,specs,imagen,unidad}=g;
  const titulo=limpiarTitulo(g.titulo);
  const famRuta=base+slug(familia.id)+'/';
  const catalogo=sitio+'/catalogo.html?pieza='+encodeURIComponent(unidad)+'#'+encodeURIComponent(familia.id);
  const visual=imagen||referencias[familia.nombre];
  const descripcion=`${comercial(g)}. ${consejo(familia.id)} Cotiza por WhatsApp. Envíos desde Monterrey a todo México.`;
  const mensaje=`Hola, quiero cotizar ${titulo}.${imagen && !g.deModelo?'':' ¿Me pueden mandar fotos?'}\n${sitio+ruta}\n\nOrigen: página web de Tractopartes Magaña`;
  const jerarquia=[['Catálogo',sitio+base],[familia.nombre,sitio+famRuta],[titulo,sitio+ruta]];
  return layout({titulo:comercial(g)+' | Monterrey · Magaña', descripcion, ruta, imagen, medir:true,
    datos:{'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:jerarquia.map(([name,item],i)=>
      ({'@type':'ListItem',position:i+1,name,item}))},
    cuerpo:enlacesJerarquia(jerarquia.slice(0,-1))+`<article class="ficha" data-patio="${esc(JSON.stringify(g.verificar))}" data-ejemplar="${esc(unidad)}" data-precios="${esc(JSON.stringify(g.cotizables||[]))}">
<figure>${visual?'<button aria-label="Ampliar imagen"><img src="'+esc(visual)+'" alt="'+esc(imagen?titulo:'Referencia de '+familia.nombre)+'" fetchpriority="high"></button>':''}
<figcaption>${imagen?(g.deModelo?'Foto de referencia del modelo':g.unidades>1?'Foto de un ejemplar':'Foto de inventario'):visual?'Referencia de la familia · Pide una foto de la pieza a ventas':'Solicita fotos de la pieza al cotizar'}</figcaption>
${(g.fotos||[]).slice(1).map((f,i)=>'<a href="'+esc(f)+'" target="_blank" rel="noopener"><img style="width:72px;height:72px;object-fit:contain" loading="lazy" src="'+esc(f)+'" alt="'+esc(titulo)+' · Vista '+(i+2)+'"></a>').join('')}</figure>
<div><div class="tag">${esc(familia.nombre)}</div><h1>${esc(titulo)}</h1>
${g.unidades>1?'<p>Especificaciones registradas para este modelo.</p>':''}
${specs.length?'<dl>'+specs.map(([k,v])=>'<div><dt>'+esc(campos[k])+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>':''}
${variante(titulo)!==titulo?'<p>Otra forma de buscar esta pieza · '+esc(variante(titulo))+'</p>':''}
<p><a href="/piezas/envios/">Envíos desde Monterrey a todo México →</a></p>
<p>${esc(consejo(familia.id))}</p>
<div class="acciones"><strong role="status" data-estado>Confirma existencias con ventas.</strong>
<a class="quote cotizar" href="${esc(wa(mensaje))}" rel="nofollow" data-cotizacion-nombre="${esc(titulo)}">Cotizar por WhatsApp</a>
<p class="hint">Consulta precio y envío a tu código postal.</p>
<a class="live" href="${esc(catalogo)}">Ver pieza en el catálogo en vivo →</a>
</div></div></article>
${relacionados.length?'<section class="more"><h2>Más en '+esc(familia.nombre)+'</h2><ul class="lista grid">'+relacionados.map(g=>'<li><a href="'+esc(g.ruta)+'">'+esc(g.titulo)+'</a></li>').join('')+'</ul></section>':''}`});
}

export function generar(stock, fichas, modelos={}, validas=null) {
  const anteriores=new Map();
  const grupos=agrupar(stock,fichas,modelos,validas,anteriores);
  const representadas=grupos.reduce((n,g)=>n+g.unidades,0);
  const excluidas=Object.values(stock.piezas||{}).filter(p=>p.familia==='fundas').length;
  const cobertura={total:stock.total,representadas,excluidas,sinReferencia:stock.total-representadas-excluidas};
  const archivos = new Map();
  const urls=[sitio+base];
  const porFamilia=Stock.familias.map(f=>({f,grupos:grupos.filter(g=>g.familia===f)})).filter(r=>r.grupos.length);
  const add=(ruta,contenido)=>archivos.set(ruta.slice(1)+'index.html',contenido);
  const lista=items=>'<ul class="lista grid">'+items.map(([n,u])=>'<li><a href="'+esc(u)+'">'+esc(n)+'</a></li>').join('')+'</ul>';
  add(base,layout({titulo:'Tractopartes y refacciones para tráiler en Monterrey | Magaña',
    descripcion:'Encuentra motores diésel, diferenciales, cofres, turbos y otras refacciones para tractocamión. Cotiza por WhatsApp en Monterrey, con envíos a todo México.',
    ruta:base, datos:{'@context':'https://schema.org','@type':'AutoPartsStore',name:negocio,
      url:tienda+'/',telephone:'+52 81 2152 9279',address:{'@type':'PostalAddress',streetAddress:'Ing. Francisco Beltrán 3163, Argentina',
        addressLocality:'Monterrey',addressRegion:'Nuevo León',postalCode:'64550',addressCountry:'MX'}},
    cuerpo:`<h1>Tractopartes y refacciones para tráiler en Monterrey</h1>
<p>Explora por tipo de pieza, revisa las especificaciones y cotiza por WhatsApp. Hacemos envíos a todo México.</p>
${lista(porFamilia.map(({f})=>[f.nombre,base+slug(f.id)+'/']))}
<p><a href="${sitio}/catalogo.html">Ver existencias de hoy en el catálogo</a></p>`}));
  if(grupos.length){
    const pagina=(ruta,titulo,cuerpo)=>{
      urls.push(sitio+ruta);
      add(ruta,layout({titulo:titulo+' | '+negocio,descripcion:titulo+'. Consulta piezas y solicita cotización desde Monterrey para todo México.',ruta,
        cuerpo:enlacesJerarquia([['Catálogo',base],['Marcas y modelos',base+'modelos/']])+'<h1>'+esc(titulo)+'</h1>'+cuerpo}));
    };
    pagina(base+'envios/','Envíos de tractopartes a todo México',
      '<h2>Antes de cotizar</h2><p>Comparte el enlace de la pieza, tu municipio y código postal. Si tienes una foto de la placa del motor o de la pieza, envíala para revisar el modelo con ventas.</p><h2>Salida desde Monterrey</h2><p>Confirma existencia, condición, costo del flete y tiempo estimado antes de pagar. Para motores y piezas pesadas, indica si cuentas con equipo de descarga o prefieres recoger en terminal.</p><a href="/piezas/">Buscar una pieza →</a>');
    const indices=new Map();
    for(const g of grupos) for(const [k,v] of g.specs){
      if(!['marca','modelo','motor'].includes(k)||v.includes(' · ')||!slug(v)||v.length>45)continue;
      const key=(k==='marca'?'marca':'modelo')+'-'+slug(v);
      if(!indices.has(key))indices.set(key,{v,items:new Set()});
      indices.get(key).items.add(g);
    }
    const menu=[];
    for(const [key,{v,items}] of indices){
      if(items.size<2)continue;
      const ruta=base+'modelos/'+key+'/';
      const t=(key.startsWith('marca-')?'Marca ':'Modelo ')+v;
      menu.push([t,ruta]);
      pagina(ruta,t+' · Refacciones en México',lista([...items].map(g=>[rotulo(g),g.ruta])));
    }
    pagina(base+'modelos/','Marcas y modelos de tractopartes',lista(menu.length?menu:grupos.map(g=>[rotulo(g),g.ruta])));
    const datos=grupos.map(g=>[rotulo(g),g.ruta,[g.familia.nombre,...g.specs.map(s=>s[1])].join(' ')]);
    archivos.set('piezas/buscar.js','const data='+JSON.stringify(datos)+';\n'+buscador.trimEnd()+'\n');
  }
  for (const {f,grupos:items} of porFamilia) {
    const ruta=base+slug(f.id)+'/';
    urls.push(sitio+ruta);
    add(ruta,layout({titulo:f.nombre+' para tractocamión en Monterrey | Magaña',
      descripcion:`${f.nombre} para tráiler y tractocamión en Monterrey. Compara modelos y especificaciones y cotiza con ${negocio} por WhatsApp.`, ruta,
      cuerpo:enlacesJerarquia([['Catálogo',base]])+'<h1>'+esc(f.nombre)+' en Monterrey</h1>'+
        '<p><a href="'+sitio+'/catalogo.html#'+encodeURIComponent(f.id)+'">Consultar existencias en vivo</a></p>'+
        '<p>'+esc(consejo(f.id))+'</p><label>Filtrar '+esc(f.nombre.toLowerCase())+' <input type="search" data-filtro placeholder="Modelo o referencia"></label> <output aria-live="polite">'+items.length+' opciones</output>'+
        '<ul class="lista grid opciones">'+items.map(g=>'<li><a href="'+esc(g.ruta)+'">'+
        (g.imagen?'<img width="96" height="84" loading="lazy" alt="" src="'+esc(g.imagen)+'">':'')+
        '<strong>'+esc(comercial(g))+'</strong><small>'+(g.deModelo?'Referencia del modelo':g.imagen?'Foto de ejemplar':'Pide fotos al cotizar')+'</small></a></li>').join('')+'</ul>'}));
    for(const [i,g] of items.entries()) {
      urls.push(sitio+g.ruta);
      const relacionados=items.slice(Math.max(0,i-3),i+4).filter(otro=>otro!==g);
      add(g.ruta,ficha(g,relacionados));
    }
  }
  if (urls.length !== archivos.size-Number(archivos.has("piezas/buscar.js")) || new Set(urls).size !== urls.length) throw Error('Rutas de catálogo duplicadas.');
  const fotos=new Map(grupos.filter(g=>g.imagen).map(g=>[sitio+g.ruta,g.fotos]));
  archivos.set('sitemap-piezas.xml','<?xml version="1.0" encoding="UTF-8"?>\n'
    +'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
    +urls.map(url=>'  <url><loc>'+esc(url)+'</loc>'+(fotos.has(url)?fotos.get(url).map(f=>'<image:image><image:loc>'+esc(f)+'</image:loc></image:image>').join(''):'')+'</url>').join('\n')+'\n</urlset>\n');
  // Los enlaces compartidos antes del desglose siguen siendo útiles.
  for (const [ruta,{anterior,opciones}] of anteriores) {
    if (archivos.has(ruta.slice(1)+'index.html')) continue;
    add(ruta,layout({titulo:anterior+' | '+negocio,descripcion:'Consulta las referencias disponibles.',ruta,
      cuerpo:'<h1>'+esc(anterior)+'</h1><p data-referencias>Elige la referencia que buscas.</p>'+
        lista([...opciones].map(([url,t])=>[t,url]))}).replace('<head>','<head><meta name="robots" content="noindex">'));
  }
  return {archivos,grupos,porFamilia,urls,cobertura};
}

async function leer(ruta) {
  const r=await fetch(firebase+'/'+ruta+'.json',{signal:AbortSignal.timeout(12000)});
  if (!r.ok) throw Error('Lectura pública '+ruta+': HTTP '+r.status);
  return r.json();
}
async function corte() {
  for(let intento=0;intento<3;intento++) {
    const [stock,fichas,modelos] = await Promise.all([leer('catalogo_disponible'),leer('fichas_publicas'),leer('media_modelo')]);
    if (!modelos || typeof modelos!=='object' || Array.isArray(modelos)) throw Error('No se pudo leer la galería por modelo.');
    const revision = await leer('inventario_patio/_ts');
    if (stock?.revision === revision && (stock.total === 0 || stock.detalles?.revision === revision)) return {stock,fichas,modelos};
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
      else if (e.isFile() && e.name==='index.html' && !archivos.has(sub)) {
        const rutaAnterior='/'+sub.slice(0,-10);
        const previo=await readFile(join(raiz,sub),'utf8');
        if(previo.includes('name="robots" content="noindex"') && !previo.includes('data-referencias'))continue;
        const nombreAnterior=previo.match(/<h1>([^<]{1,200})<\/h1>/)?.[1]||'Pieza';
        const aviso=layout({titulo:'Consulta alternativas | '+negocio,descripcion:'Consulta otras piezas disponibles.',ruta:rutaAnterior,
          cuerpo:'<h1>'+esc(nombreAnterior)+'</h1><p>Esta ficha ya no aparece en el inventario vigente.</p><a href="/piezas/">Ver otras piezas disponibles →</a>'}).replace('<head>','<head><meta name="robots" content="noindex">');
        await writeFile(join(raiz,sub),aviso);
      }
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
  const {stock,fichas,modelos}=await corte();
  // Solo se solicita la URL pública normalizada de las fotos ya seleccionadas.
  const candidatas=new Set();
  agrupar(stock,fichas,modelos,null,new Map(),candidatas);
  const pendientes=[...candidatas];
  const validas=new Set();
  await Promise.all(Array.from({length:8},async()=>{
    while(pendientes.length){
      const url=pendientes.pop();
      const r=await fetch(url,{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(8000)});
      if(r.ok&&/^image\//i.test(r.headers.get('content-type')||''))validas.add(url);
      else if(![403,404,410].includes(r.status))throw Error('No se pudo verificar el servicio de fotos');
    }
  }));
  const {archivos,grupos,porFamilia,cobertura}=generar(stock,fichas,modelos,validas);
  console.log({cobertura});
  if(cobertura.sinReferencia) console.warn('::warning::Unidades sin ficha por falta de referencia: '+cobertura.sinReferencia);
  console.log({individuales:grupos.filter(g=>g.imagen&&!g.deModelo).length,compartidas:grupos.filter(g=>g.deModelo).length,imagenesVerificadas:validas.size});
  if(!grupos.length)archivos.set('piezas/buscar.js','const data=[];\n'+buscador.trimEnd()+'\n');
  if(await leer('inventario_patio/_ts')!==stock.revision) throw Error('Cambió la revisión durante la verificación de imágenes');
  await aplicar(raiz,archivos);
  console.log(JSON.stringify({unidades:stock.total,unidadesIdentificadas:grupos.reduce((n,g)=>n+g.unidades,0),revision:stock.revision,modelos:grupos.length,familias:porFamilia.length,
    ejemplos:grupos.filter(g=>/rockwell|cofre freightliner|cummins l10/i.test(g.titulo)).slice(0,8).map(g=>({titulo:g.titulo,ruta:g.ruta}))}));
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) await main();
