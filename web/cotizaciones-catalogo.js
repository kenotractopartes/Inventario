// El marco atribuye el clic a la tienda. A pantalla completa se usa la medición del catálogo.
(() => {
  'use strict';
  const tienda = 'https://tractopartes.com';
  const patio = 'https://fotonas.tractopartes.com';
  const destinos = new Set([tienda, 'https://www.tractopartes.com']);
  const enTienda = destinos.has(location.origin);
  const enPatio = location.origin === patio && location.pathname === '/catalogo.html';
  if ((!enTienda && !enPatio) || window.tmaCotizacionesActivo) return;
  window.tmaCotizacionesActivo = true;
  // Cada sitio usa el destino de Analytics que ya tiene configurado.
  const medicion = enPatio ? 'G-57V1DFFQG8' : 'G-3EKQXBEP8S';
  const mensaje = 'tma-cotizar-pieza-v1';

  function registrar(nombre, url) {
    window.dataLayer = window.dataLayer || [];
    function tag() { window.dataLayer.push(arguments); }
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
    } else if (a.dataset.cotizacionClave) {
      const nombre = a.dataset.cotizacionNombre;
      const clave = a.dataset.cotizacionClave;
      if (window.parent !== window && desdeTienda) {
        window.parent.postMessage({tipo:mensaje,nombre,clave}, origen);
      } else if (window.parent === window) {
        registrarPatio(nombre, clave);
      }
    }
  }
  document.addEventListener('click', clic, true);
  document.addEventListener('auxclick', clic, true);
})();

;(()=>{
 if(!document.createElement||window.tmaFolios)return
 const s=document.createElement('script')
 s.src='https://fotonas.tractopartes.com/web/folios-entrada27.js'
 document.head.appendChild(s)
})()
;if(typeof document!=='undefined'&&document.createElement){
 const js=document.createElement('script')
 js.src='https://fotonas.tractopartes.com/web/solicitar-movil.js'
 document.head.appendChild(js)
}
