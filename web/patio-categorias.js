// Se carga en el escaparate de Leadway. La existencia procede del catálogo público.
(() => {
  'use strict';
  if (window.tmaPatioCategorias) return;
  window.tmaPatioCategorias = true;
  const base = 'https://fotonas.tractopartes.com/catalogo.html';
  const familias = {
    'arboles-de-levas':'arboles', 'cabezas-de-motor':'cabezas',
    'campanas-de-motor':'campanas', 'cigeales':'ciguenales',
    'turbo-motores':'turbos', 'quinta-rueda':'quintaRueda',
    'complementos-de-cabina':'complementos', 'coleccionotro':'otros',
    cabinas:'cabinas', chasis:'chasis', cofres:'cofres', compresores:'compresores',
    diferenciales:'diferenciales', fanclutches:'fanclutches', inyectores:'inyectores',
    mancuernas:'mancuernas', motores:'motores', puertas:'puertas',
    radiadores:'radiadores', transmisiones:'transmisiones'
  };
  const familiasAdicionales = {fundas:'Fundas', cortes:'Cortes', monoblocks:'Monoblocks',
    computadoras:'Computadoras', arneses:'Arneses'};
  const tarjetasPorPagina = 18;
  const origen = new URL(base).origin;
  let categoriaAbierta;
  const moneda = new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});

  function el(tipo, clase, contenido) {
    const nodo = document.createElement(tipo);
    if (clase) nodo.className = clase;
    if (contenido) nodo.textContent = contenido;
    return nodo;
  }
  function tarjeta(pieza) {
    const nodo = el('article','tma-pieza');
    const imagen = el('div','tma-imagen');
    try {
      const url = new URL(pieza.foto);
      if (url.protocol === 'https:') {
        const foto = el('img');
        foto.src = url.href;
        foto.alt = '';
        foto.loading = 'lazy';
        foto.decoding = 'async';
        imagen.append(foto);
      }
    } catch {}
    if (!imagen.firstChild) imagen.textContent = 'Foto por WhatsApp';
    const detalle = el('div','tma-detalle');
    detalle.append(el('h3',null,pieza.nombre));
    if (pieza.sub) detalle.append(el('p',null,pieza.sub));
    detalle.append(el('p','tma-stock',pieza.n === 1 ? '1 disponible en patio' : pieza.n + ' disponibles en patio'));
    if (Number.isFinite(pieza.precio) && pieza.precio > 0) detalle.append(el('p','tma-importe',moneda.format(pieza.precio) + ' MXN'));
    const enlace = el('a','tma-cotizar','Cotizar por WhatsApp');
    enlace.href = 'https://wa.me/528121529279?text=' + encodeURIComponent(pieza.mensaje);
    enlace.target = '_blank';
    enlace.rel = 'noopener';
    function medir(evento) {
      if (!evento.isTrusted || evento.button !== (evento.type === 'click' ? 0 : 1)) return;
      window.dataLayer = window.dataLayer || [];
      const datos = {send_to:'G-3EKQXBEP8S',page_title:[pieza.nombre,pieza.sub].filter(Boolean).join(' · '),
        page_location:origen + '/catalogo/pieza/' + encodeURIComponent(pieza.clave.slice(0,220)),transport_type:'beacon'};
      function tag(){ window.dataLayer.push(arguments); }
      tag('event','cotizar_pieza',datos);
    }
    enlace.addEventListener('click',medir);
    enlace.addEventListener('auxclick',medir);
    detalle.append(enlace);
    nodo.append(imagen,detalle);
    return nodo;
  }
  function navAdicional(ancla) {
    const nav=el('nav');
    nav.id='tma-familias-de-patio';
    nav.setAttribute('aria-label','Más categorías');
    nav.style.cssText='max-width:1200px;margin:12px auto;display:flex;flex-wrap:wrap;gap:8px 20px;padding:0 16px;';
    for (const [familia,nombre] of Object.entries(familiasAdicionales)) {
      const enlace=el('a',null,nombre);
      enlace.href='/productos?familia='+encodeURIComponent(familia);
      enlace.style.textDecoration='underline';
      nav.append(enlace);
    }
    ancla.before(nav);
  }
  function abrirCategoria(ruta, ancla, familia, adicional) {
    const bloque = el('section');
    bloque.id = 'tma-existencias-patio';
    bloque.dataset.ruta = ruta;
    bloque.className = 'tma-categoria';
    const css=el('style');
    css.textContent=`
      .tma-categoria{max-width:1200px;width:100%;margin:14px auto 28px;padding:0 16px;color:#263238;text-align:left;font:inherit;box-sizing:border-box}
      .tma-categoria h2{font-size:clamp(1.35rem,3vw,1.95rem);margin:.3em 0}
      .tma-categoria .tma-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,215px),1fr));gap:16px}
      .tma-categoria .tma-pieza{border:1px solid #dbe0e3;border-radius:8px;overflow:hidden;display:flex;flex-direction:column;background:#fff;min-width:0}
      .tma-categoria .tma-imagen{background:#f2f4f5;aspect-ratio:4/3;display:grid;place-items:center;color:#495961;overflow:hidden;font-size:14px}
      .tma-categoria .tma-imagen img{width:100%;height:100%;object-fit:contain;min-width:0;min-height:0}
      .tma-categoria .tma-detalle{display:flex;flex-direction:column;align-items:start;flex:1;padding:12px;gap:6px}
      .tma-categoria .tma-detalle h3{font-size:1rem;line-height:1.3;overflow-wrap:anywhere;margin:0}
      .tma-categoria p{margin:0}
      .tma-categoria .tma-stock{color:#15583f;font-size:.875rem}
      .tma-categoria .tma-importe{font-weight:650}
      .tma-categoria .tma-cotizar{margin-top:auto;display:inline-block;padding:8px 10px;border-radius:4px;background:#175643;color:white;font-weight:600;text-decoration:none}
      .tma-categoria .tma-controles{margin:8px 0 14px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
      .tma-categoria input{border:1px solid #a9b4bc;border-radius:4px;padding:7px;max-width:100%}
      .tma-categoria button{margin-top:14px;border:1px solid #a9b4bc;border-radius:4px;padding:7px 12px;background:white;color:inherit;cursor:pointer}
      @media(max-width:520px){.tma-categoria{padding:0 12px}.tma-categoria .tma-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.tma-categoria .tma-detalle{padding:8px}.tma-categoria .tma-cotizar{font-size:.83rem}}
    `;
    const titulo=el('h2',null,adicional || 'Disponibles en patio');
    const barra=el('div','tma-controles');
    const estado=el('p',null,'Consultando existencias…');
    estado.setAttribute('role','status');
    const filtro=el('input');
    filtro.type='search';
    filtro.placeholder='Buscar en esta categoría';
    filtro.setAttribute('aria-label','Buscar en esta categoría');
    filtro.hidden=true;
    barra.append(estado,filtro);
    const rejilla=el('div','tma-grid');
    const mas=el('button',null,'Ver más piezas');
    mas.type='button';
    mas.hidden=true;
    const marco=el('iframe');
    marco.hidden=true;
    marco.referrerPolicy='origin';
    marco.title='Existencias de Inventario';
    marco.src=base+'?familiaTienda='+encodeURIComponent(familia)+'&v=0812';
    const volver=el('a',null,'Todas las categorías');
    volver.href='/productos';
    if (adicional) bloque.append(volver);
    bloque.append(css,titulo,barra,rejilla,mas,marco);
    let datos=null, confirmado=false, visibles=tarjetasPorPagina;
    const normalize=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
    function pintar() {
      const busqueda=normalize(filtro.value.trim());
      const filtradas=(datos||[]).filter(p=>normalize(p.nombre+' '+p.sub).includes(busqueda));
      estado.textContent=datos === null ? 'En este momento no pudimos confirmar existencias.' :
        !filtradas.length ? (busqueda ? 'No encontramos coincidencias.' : 'Por ahora no hay piezas disponibles.') :
        filtradas.reduce((total,p)=>total+p.n,0)+' piezas disponibles';
      filtro.hidden=(datos?.length||0)<=tarjetasPorPagina && !busqueda;
      rejilla.replaceChildren(...filtradas.slice(0,visibles).map(tarjeta));
      mas.hidden=filtradas.length<=visibles;
    }
    let limite=setTimeout(pintar,11000);
    categoriaAbierta={familia,marco,recibir(filas){
      if (filas===null && !confirmado) return;
      confirmado=true;
      clearTimeout(limite);
      datos=filas;
      pintar();
    },cerrar(){
      clearTimeout(limite);
      if(adicional) { ancla.hidden=false; ancla.style.removeProperty('display'); }
    }};
    filtro.addEventListener('input',()=>{visibles=tarjetasPorPagina;pintar();});
    mas.addEventListener('click',()=>{const anterior=visibles;visibles+=tarjetasPorPagina;pintar();rejilla.children[anterior]?.querySelector('a')?.focus();});
    if (adicional) {
      ancla.hidden=true;
      ancla.style.display='none';
    }
    ancla.before(bloque);
  }
  window.addEventListener('message', e => {
    const c=categoriaAbierta;
    const d=e.data;
    if (!c || e.origin!==origen || c.marco.contentWindow!==e.source ||
        d?.tipo!=='tma-categoria-patio-v1' || d.familia!==c.familia) return;
    if(d.tarjetas===null){c.recibir(null);return;}
    if(!Array.isArray(d.tarjetas))return;
    c.recibir(d.tarjetas.filter(p=>p && typeof p.nombre==='string' && typeof p.sub==='string' &&
      typeof p.clave==='string' && typeof p.mensaje==='string' && Number.isSafeInteger(p.n) && p.n>0));
  });

  function insertar() {

    const ruta = location.pathname.replace(/\/$/, '');
    const solicitada = ruta==='/productos' ? new URLSearchParams(location.search).get('familia') : null;
    const adicional = Object.hasOwn(familiasAdicionales,solicitada) ? solicitada : null;
    const clave=ruta+(adicional?'?familia='+adicional:'');
    const anterior = document.getElementById('tma-existencias-patio');
    const nav = document.getElementById('tma-familias-de-patio');
    if (anterior?.dataset.ruta === clave) return;
    categoriaAbierta?.cerrar();
    categoriaAbierta=undefined;
    anterior?.remove();
    nav?.remove();
    const chasis = ruta === '/detalle-producto/product/chasis';
    const coleccion = ruta.match(/^\/productos\/collections\/([^/]+)$/);
    if (!chasis && !coleccion && ruta !== '/productos') return;
    const slug=coleccion?.[1];
    const familia = chasis ? 'chasis' : adicional || (Object.hasOwn(familias,slug)?familias[slug]:'');
    const destino = base + (familia ? '#' + familia : '');
    const ancla = chasis ? document.querySelector('a[href="' + destino + '"]') :
      document.querySelector('.c-store-product-list, .product-list-container');
    if (!ancla) return false;
    if (!chasis && familia) {
      abrirCategoria(clave,ancla,familia,adicional && familiasAdicionales[adicional]);
      return true;
    }
    if (ruta==='/productos') navAdicional(ancla);
    const bloque = document.createElement('details');
    bloque.id = 'tma-existencias-patio';
    bloque.dataset.ruta = clave;
    bloque.style.cssText = 'margin:16px auto;padding:12px 16px;border:1px solid #cad4d8;border-radius:6px;background:white;color:#17323d;max-width:1200px;text-align:left;';
    const titulo = document.createElement('summary');
    titulo.textContent = chasis ? 'Chasis disponibles hoy en patio' : 'Ver existencias de patio y cotizar por WhatsApp';
    titulo.style.cssText = 'cursor:pointer;font:600 17px/1.4 system-ui;';
    bloque.append(titulo);
    const enlace = document.createElement('a');
    enlace.href = destino;
    enlace.textContent = 'Abrir catálogo de patio en pantalla completa';
    enlace.style.cssText = 'display:inline-block;padding:8px 0;color:#155c75;text-decoration:underline;';
    bloque.append(enlace);
    function abrir() {
      if (!bloque.open || bloque.querySelector('iframe')) return;
      const marco = document.createElement('iframe');
      marco.title = titulo.textContent;
      marco.src = destino;
      marco.style.cssText = 'display:block;width:100%;height:65vh;min-height:300px;border:0;';
      bloque.append(marco);
    }
    bloque.addEventListener('toggle', abrir);
    // Las fichas de chasis conservan su enlace si el navegador bloquea el marco.
    if (chasis) {
      (ancla.closest('p') || ancla).after(bloque);
      bloque.open = true;
      abrir();
    } else {
      ancla.before(bloque);
    }
    return true;
  }
  let pendiente = false;
  const actualizar = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; insertar(); });
  };
  insertar();
  new MutationObserver(actualizar).observe(document.body, {childList:true, subtree:true});
  window.addEventListener('popstate', actualizar);
})();
