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
        continue;
      }
      const direccion = new URL('https://wa.me/528121529279');
      direccion.searchParams.set('text', 'Hola, ¿me pueden cotizar ' + titulo + ' y confirmar disponibilidad? ' + location.origin + location.pathname);
      if (previo?.href === direccion.href) continue;
      const enlace = previo || document.createElement('a');
      enlace.dataset.tmaCotizar = '';
      enlace.href = direccion.href;
      enlace.textContent = 'Cotizar por WhatsApp';
      enlace.style.cssText = 'display:inline-flex;margin:8px 0 16px;padding:10px 16px;background:#175643;color:white;border-radius:5px;font:600 16px/1.4 system-ui;text-decoration:none';
      aviso.parentElement.after(enlace);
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
