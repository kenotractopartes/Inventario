// Se carga en el escaparate de Leadway. La existencia procede del catálogo público.
(() => {
  'use strict';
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
  function insertar() {
    const ruta = location.pathname.replace(/\/$/, '');
    const anterior = document.getElementById('tma-existencias-patio');
    if (anterior?.dataset.ruta === ruta) return;
    anterior?.remove();
    const chasis = ruta === '/detalle-producto/product/chasis';
    const coleccion = ruta.match(/^\/productos\/collections\/([^/]+)$/);
    if (!chasis && !coleccion && ruta !== '/productos') return;
    const familia = chasis ? 'chasis' : (coleccion && familias[coleccion[1]]) || '';
    const destino = base + (familia ? '#' + familia : '');
    const ancla = chasis ? document.querySelector('a[href="' + destino + '"]') :
      document.querySelector('.c-store-product-list, .product-list-container');
    if (!ancla) return false;
    const bloque = document.createElement('details');
    bloque.id = 'tma-existencias-patio';
    bloque.dataset.ruta = ruta;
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
