// El marco atribuye el clic a la tienda. A pantalla completa se usa la medición del catálogo.
(() => {
  'use strict';
  const tienda = 'https://tractopartes.com';
  const patio = 'https://fotonas.tractopartes.com';
  const destinos = new Set([tienda, 'https://www.tractopartes.com']);
  const enTienda = destinos.has(location.origin);
  const enPatio = location.origin === patio && location.pathname === '/catalogo.html';
  const enFicha = location.origin === patio && /^\/piezas\/[^/]+\/[^/]+\/$/.test(location.pathname);
  if ((!enTienda && !enPatio && !enFicha) || window.tmaCotizacionesActivo) return;
  window.tmaCotizacionesActivo = true;
  // Cada sitio usa el destino de Analytics que ya tiene configurado.
  const medicion = (enPatio || enFicha) ? 'G-57V1DFFQG8' : 'G-3EKQXBEP8S';
  const mensaje = 'tma-cotizar-pieza-v1';

  function tag() {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(arguments);
  }

  if (enFicha) {
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + medicion;
    tag('js', new Date());
    tag('config', medicion, {allow_google_signals:false, allow_ad_personalization_signals:false});
    document.head.appendChild(script);
  }

  function registrar(nombre, url) {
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
      if (!a.hasAttribute('data-tma-cotizar')) return;
      const ficha = a.closest('.c-product-details');
      const nombre = ficha?.querySelector('.hl-product-detail-product-name')?.textContent.trim();
      if (nombre && location.pathname.startsWith('/detalle-producto/product/')) {
        registrar(nombre, tienda + location.pathname);
      }
    } else if (enFicha && a.dataset.cotizacionNombre) {
      registrar(a.dataset.cotizacionNombre.slice(0, 250), patio + location.pathname);
    } else if (enPatio && a.dataset.cotizacionClave) {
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
