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

  const q=new URLSearchParams(location.search);
  const codigo=q.get('utm_content'), anuncio=q.get('anuncio');
  const grupos={isx:'6e446a866a4c','9400':'e6236ae3130b',dd15:'cc519e1c8ba6',cascadia:'1eb64bd1cc9a',eaton:'5c82d44cecbe'};
  const pago=q.get('utm_source')==='google' && q.get('utm_medium')==='cpc' &&
    q.get('utm_campaign')==='tma_busqueda_prueba' && Object.hasOwn(grupos,codigo) &&
    location.pathname.endsWith('-'+grupos[codigo]+'/');
  const referencia=pago?'G-'+codigo+(/^[1-9]\d{0,17}$/.test(anuncio)?'-'+anuncio:''):'';
  if(referencia) for(const a of document.querySelectorAll('a[data-cotizacion-nombre]')){
    const url=new URL(a.href);
    if(url.origin!=='https://wa.me'||url.pathname!=='/528121529279')continue;
    url.searchParams.set('text',(url.searchParams.get('text')||'').replace('\n\nOrigen:', '\nRef. '+referencia+'\n\nOrigen:'));
    a.href=url.href;
    // El archivo de folios compartido con Leadway tiene una firma fija.
    // Conserva el título limpio en Analytics y guarda la referencia junto a la pieza en el folio.
    a.dataset.tituloOriginal=a.dataset.cotizacionNombre;
    a.dataset.cotizacionNombre='['+referencia.replace(/(\d{6})(?=\d)/g,'$1.')+'] '+a.dataset.tituloOriginal;
  }
  function registrar(e) {
    if (!e.isTrusted || e.button !== (e.type === 'click' ? 0 : 1)) return;
    const enlace = e.target.closest?.('a[data-cotizacion-nombre]');
    if (!enlace || enlace.hostname !== 'wa.me') return;
    tag('event', 'cotizar_pieza', {
      send_to:medicion, ...(referencia?{referencia_anuncio:referencia}:{}), page_title:(enlace.dataset.tituloOriginal||enlace.dataset.cotizacionNombre).slice(0, 250),
      page_location:location.origin + location.pathname, transport_type:'beacon',
    });
  }
  document.addEventListener('click', registrar, true);
  document.addEventListener('auxclick', registrar, true);
})();

;(()=>{
 if(!document.createElement||window.tmaFolios)return
 const s=document.createElement('script')
 s.src='https://fotonas.tractopartes.com/web/folios-entrada27.js'
 document.head.appendChild(s)
})()
