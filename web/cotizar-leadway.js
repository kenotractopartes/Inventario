// Leadway controla el carrito. Este enlace permite preguntar por una ficha sin compra.
(() => {
  'use strict';
  const selector = '.c-product-details';
  function actualizar() {
    for (const ficha of document.querySelectorAll(selector)) {
      const aviso = ficha.querySelector('.ecomm-price-desktop-container .unavailable');
      const titulo = ficha.querySelector('.hl-product-detail-product-name')?.textContent.trim();
      const previo = ficha.querySelector('a[data-tma-cotizar]');
      if (!aviso || !titulo) {
        previo?.remove();
        ficha.querySelector('[data-patio-opcion]')?.remove();
        continue;
      }
      const direccion = new URL('https://wa.me/528121529279');
      direccion.searchParams.set('text', 'Hola, ¿me pueden cotizar ' + titulo + ' y confirmar disponibilidad? ' + location.origin + location.pathname);
      // Leadway controla el carrito. Las alternativas nunca habilitan la compra.
      const ruta=location.pathname.replace(/\/$/,'').split('/').pop();
      const opciones={
        'cofre-international-1':['Cofre para International 9400','cofres/cofre-international-9400-e6236ae3130b/'],
        'diferencial-eaton-2':['Diferencial Eaton Paso 12/37, 46 Mil libras Trasero','diferenciales/diferencial-eaton-12-37-trasero-46000-lb-5c82d44cecbe/']
      };
      const opcion=opciones[ruta];
      const modelo=opcion?.[0]===titulo;
      const destino='https://fotonas.tractopartes.com/piezas/'+(modelo?opcion[1]:'');
      const texto='Compra en línea no disponible. Consulta existencias en patio.';
      if(aviso.textContent!==texto) aviso.textContent=texto;
      if(previo?.href===direccion.href && ficha.querySelector('[data-patio-opcion]')?.href===destino) continue;
      ficha.querySelector('[data-patio-opcion]')?.remove();
      const patio=document.createElement('a');
      patio.dataset.patioOpcion='';
      patio.href=destino;
      patio.textContent=modelo?'Consultar este modelo en patio →':'Consultar otras piezas en patio →';
      patio.style.cssText='display:block;margin:8px 0;text-decoration:underline;color:#175643;font-weight:600';
      const enlace = previo || document.createElement('a');
      enlace.dataset.tmaCotizar = '';
      enlace.href = direccion.href;
      enlace.textContent = 'Cotizar por WhatsApp';
      enlace.style.cssText = 'display:inline-flex;margin:8px 0 16px;padding:10px 16px;background:#175643;color:white;border-radius:5px;font:600 16px/1.4 system-ui;text-decoration:none';
      aviso.parentElement.after(patio,enlace);
    }
  }
  let pendiente = false;
  function programar() {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; actualizar(); });
  }
  actualizar();
  new MutationObserver(programar).observe(document.body, {childList:true,subtree:true,characterData:true});
  window.addEventListener('popstate', programar);
})();
