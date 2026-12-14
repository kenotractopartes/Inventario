// Mismo evento y flujo de Analytics que usa el catálogo de patio en Campañas.
(() => {
  'use strict';
  const medicion = 'G-57V1DFFQG8';
  window.dataLayer = window.dataLayer || [];
  function tag() { window.dataLayer.push(arguments); }

  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + medicion;
  tag('js', new Date());
  tag('config', medicion, {allow_google_signals:false, allow_ad_personalization_signals:false});
  document.head.appendChild(script);

  function registrar(e) {
    if (!e.isTrusted || e.button !== (e.type === 'click' ? 0 : 1)) return;
    const enlace = e.target.closest?.('a[data-cotizacion-nombre]');
    if (!enlace || enlace.hostname !== 'wa.me') return;
    tag('event', 'cotizar_pieza', {
      send_to:medicion, page_title:enlace.dataset.cotizacionNombre.slice(0, 250),
      page_location:location.origin + location.pathname, transport_type:'beacon',
    });
  }
  document.addEventListener('click', registrar, true);
  document.addEventListener('auxclick', registrar, true);
})();

;(()=>{
 if(!document.createElement||window.tmaFolios)return
 const s=document.createElement('script')
 s.src='https://fotonas.tractopartes.com/web/folios.js'
 document.head.appendChild(s)
})()
