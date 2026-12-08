// Portadas web derivadas de fotografías públicas. El archivo fuente queda en la galería.
(() => {
  'use strict';
  const ruta = 'https://fotonas.tractopartes.com/web/img/recortes/';
  const selector = '.tma-imagen img, .pz .foto img, .c-store-product-list img, .product-list-container img';
  const fuentes = new Set(['firebasestorage.googleapis.com', 'assets.cdn.filesafe.space']);
  const activos = new WeakMap();
  const claves = new Map();
  const observadas = new WeakSet();
  const cercanas = new WeakSet();
  let cargando;

  function rutaFuente(valor) {
    try {
      let url = new URL(valor);
      if (url.hostname === 'images.leadconnectorhq.com' && url.href.includes('/u_https://')) {
        url = new URL(url.href.slice(url.href.indexOf('/u_https://') + 3));
      }
      return url.protocol === 'https:' && fuentes.has(url.hostname) ? url.hostname + url.pathname : '';
    } catch { return ''; }
  }

  function clave(fuente) {
    if (!claves.has(fuente)) {
      const contenido = new TextEncoder().encode(fuente);
      claves.set(fuente, crypto.subtle.digest('SHA-256', contenido).then(bytes =>
        Array.from(new Uint8Array(bytes).slice(0,12), numero => numero.toString(16).padStart(2,'0')).join('')));
    }
    return claves.get(fuente);
  }

  function recortes() {
    cargando ??= fetch(ruta + 'portadas.json', {credentials:'omit', cache:'no-cache'})
      .then(respuesta => respuesta.ok ? respuesta.json() : [])
      .then(lista => new Set(Array.isArray(lista) ? lista : []))
      .catch(() => new Set());
    return cargando;
  }

  function aplicar(imagen) {
    const original = imagen.src;
    const marca = imagen.getAttribute('src');
    if (activos.get(imagen) === marca || original.includes('#tma-ref-')) return;
    const fuente = rutaFuente(original);
    if (!fuente) return;
    activos.set(imagen,marca);
    Promise.all([clave(fuente),recortes()]).then(([id,disponibles]) => {
      if (!disponibles.has(id) || !imagen.isConnected || imagen.getAttribute('src') !== marca) return;
      const limpia = ruta + id + '.webp';
      const srcset = imagen.getAttribute('srcset');
      const foto = new Image();
      foto.onload = () => {
        if (!imagen.isConnected || imagen.getAttribute('src') !== marca) return;
        activos.set(imagen,limpia);
        if (srcset) imagen.removeAttribute('srcset');
        imagen.src = limpia;
        imagen.setAttribute('data-tma-recorte','');
        imagen.addEventListener('error',() => {
          if (imagen.src !== limpia) return;
          activos.set(imagen,marca);
          imagen.removeAttribute('data-tma-recorte');
          imagen.src = original;
          if (srcset) imagen.setAttribute('srcset',srcset);
        },{once:true});
      };
      foto.src = limpia;
    }).catch(() => {});
  }

  if (!window.crypto?.subtle) return;
  const observador = new IntersectionObserver(entradas => {
    for (const {target,isIntersecting} of entradas) {
      if (isIntersecting) {
        cercanas.add(target);
        aplicar(target);
      } else cercanas.delete(target);
    }
  }, {rootMargin:'250px'});
  let agendado = false;
  function buscar() {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(() => {
      agendado = false;
      for (const imagen of document.querySelectorAll(selector)) {
        if (!observadas.has(imagen)) {
          observadas.add(imagen);
          observador.observe(imagen);
        } else if (cercanas.has(imagen)) aplicar(imagen);
      }
    });
  }
  const css = document.createElement('style');
  css.textContent = '.tma-imagen img[data-tma-recorte],.pz .foto img[data-tma-recorte]{padding:6%;box-sizing:border-box;object-fit:contain}';
  document.head.append(css);
  buscar();
  new MutationObserver(registros => {
    const retirar = imagen => {
      if (!imagen.isConnected && observadas.has(imagen)) {
        observador.unobserve(imagen);
        observadas.delete(imagen);
        cercanas.delete(imagen);
      }
    };
    for (const {removedNodes} of registros) for (const nodo of removedNodes) {
      if (nodo.nodeType !== 1) continue;
      if (nodo.tagName === 'IMG') retirar(nodo);
      nodo.querySelectorAll('img').forEach(retirar);
    }
    buscar();
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['src','srcset']});
})();
