// Un clic de pieza se atribuye a la propiedad de la tienda, también dentro del catálogo.
(() => {
  'use strict';
  const tienda = 'https://tractopartes.com';
  const patio = 'https://fotonas.tractopartes.com';
  const destinos = new Set([tienda, 'https://www.tractopartes.com']);
  const enTienda = destinos.has(location.origin);
  const enPatio = location.origin === patio && location.pathname === '/catalogo.html';
  if ((!enTienda && !enPatio) || window.tmaCotizacionesActivo) return;
  window.tmaCotizacionesActivo = true;
  const medicion = 'G-3EKQXBEP8S';
  const mensaje = 'tma-cotizar-pieza-v1';
  let destinoPreparado = false;

  function registrar(nombre, url) {
    window.dataLayer = window.dataLayer || [];
    function tag() { window.dataLayer.push(arguments); }
    // El catálogo independiente tiene su propia propiedad. Sólo se añade el
    // destino de tienda si el cliente llegó desde ella. No genera otra visita.
    if (enPatio && !destinoPreparado) {
      tag('config', medicion, {send_page_view:false, allow_google_signals:false, allow_ad_personalization_signals:false});
      destinoPreparado = true;
    }
    tag('event', 'cotizar_pieza', {send_to:medicion, page_title:nombre, page_location:url, transport_type:'beacon'});
  }

  function registrarPatio(nombre, clave) {
    if (typeof nombre !== 'string' || !nombre.trim() || typeof clave !== 'string' || !clave.trim()) return;
    const url = patio + '/catalogo/pieza/' + encodeURIComponent(clave.slice(0, 220));
    registrar(nombre.slice(0, 250), url);
  }

  if (enTienda) {
    window.addEventListener('message', e => {
      if (e.origin !== patio || e.data?.tipo !== mensaje) return;
      const marco = document.querySelector('#tma-existencias-patio iframe');
      if (marco && marco.contentWindow === e.source) registrarPatio(e.data.nombre, e.data.clave);
    });
  }
  const origen = document.referrer ? new URL(document.referrer).origin : '';
  const desdeTienda = destinos.has(origen);
  if (enPatio && window.parent === window && desdeTienda) {
    history.replaceState({...history.state, tmaDesdeTienda:true}, '');
  }

  function clic(e) {
    if (!e.isTrusted || (e.type === 'click' ? e.button !== 0 : e.button !== 1)) return;
    const a = e.target.closest?.('a[href]');
    if (!a || !['wa.me','api.whatsapp.com','web.whatsapp.com','wa.link'].includes(a.hostname)) return;
    if (enTienda) {
      const ficha = a.closest('.c-product-details');
      const nombre = ficha?.querySelector('.hl-product-detail-product-name')?.textContent.trim();
      if (nombre && location.pathname.startsWith('/detalle-producto/product/')) {
        registrar(nombre, tienda + location.pathname);
      }
    } else if (a.dataset.cotizacionClave) {
      const nombre = a.dataset.cotizacionNombre;
      const clave = a.dataset.cotizacionClave;
      if (window.parent !== window && desdeTienda) {
        window.parent.postMessage({tipo:mensaje,nombre,clave}, origen);
      } else if (window.parent === window && (desdeTienda || history.state?.tmaDesdeTienda)) {
        registrarPatio(nombre, clave);
      }
    }
  }
  document.addEventListener('click', clic, true);
  document.addEventListener('auxclick', clic, true);
})();
