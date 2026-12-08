((root) => {
  'use strict';
  const origen = 'https://fotonas.tractopartes.com';
  const portadas = {
    motores:'69a8d10fb003fa478b9b4d9d', arboles:'69aaf27b6805aabeeab63f11',
    compresores:'69ab07687bdf3816e9a317cc', transmisiones:'69ab156236702f18d51f170d',
    inyectores:'69c55ca49619ac6fa0885921', turbos:'69ab08a5c728185628ae4933',
    mancuernas:'69c56b1de249816f22143038', cabinas:'69a8d10f6fa65864dbceb731',
    cofres:'69d41f423b2aa54fd7c88246', fanclutches:'69ab08198f1e97cb17f6f0d2',
    diferenciales:'69aaf8a4c728180079ab3a17', cabezas:'69ab08d5b003fafda1ee04df',
    ciguenales:'69ab07e37bdf380215a32aac', puertas:'69a8d10f6fa6588feaceb732',
    quintaRueda:'69a8d10f36702fbd83caf1a2', radiadores:'69a8d10fc7e71f472ee36f70',
    campanas:'69c55ca452ad3b7cfdd5781d', chasis:'69d7d9fa9c84d38e9e7afa6b',
    complementos:'69e27085a136e5e506657459', otros:'69e270141c1a09bb0188c2fb'
  };
  const propias = new Set(['cortes','monoblocks','computadoras','arneses']);
  const colores = [
    ['verde', /\b(?:detroit|ddec|dd[- ]?(?:4|5|6|13|15|16)|(?:serie|series)\s*(?:50|60))\b/i],
    ['amarillo', /\b(?:caterpillar|cat|c\s?(?:7|9|10|11|12|13|15|16|18)|3126|3176|3306|3406|3408)\b/i],
    ['rojo', /\b(?:cummins|big\s?cam|is[xmlbce](?:\d{1,4})?(?:egr|sinegr|conegr)?|x15|n14|kenworth|kw|peterbilt|international|navistar|maxx?\s?force|scania)\b/i],
    ['azul', /\b(?:freightliner|freigthliner|cascadia|columbia|volvo|vnl|paccar|mx[- ]?\d+|px[- ]?\d+|ford|allison|eaton|fuller|meritor|dana|zf)\b/i],
    ['naranja', /\b(?:mack|mp\s?(?:7|8|10))\b/i],
    ['gris', /\b(?:mercedes(?:-benz)?|spicer|rockwell|jost)\b/i]
  ];

  function color(...textos) {
    for (const entrada of textos) {
      const texto = String(entrada || '').normalize('NFD').replace(/\p{Diacritic}/gu, '');
      const regla = colores.find(([,patron]) => patron.test(texto));
      if (regla) return regla[0];
    }
    return 'gris';
  }

  function segura(url) {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' ? u.href : '';
    } catch { return ''; }
  }

  function foto(medio) {
    if (!medio || medio.t === 'video') return '';
    return segura(medio.mini) || segura(medio.web) || segura(medio.hd);
  }

  function referencia(familia, ...textos) {
    const url = propias.has(familia) ? origen + '/web/img/categorias-patio/' + familia + '.jpg'
      : 'https://images.leadconnectorhq.com/image/f_webp/q_80/r_400/u_https://assets.cdn.filesafe.space/X5IvuUwUt1zHBGlNSCNF/media/' +
        (Object.hasOwn(portadas,familia) ? portadas[familia] : portadas.otros) + '.png';
    return url + '#tma-ref-' + color(...textos);
  }

  root.FotosPatio = {segura, foto, referencia};
  if (!root.document) return;
  root.document.addEventListener('error', e => {
    const imagen = e.target;
    if (imagen.tagName !== 'IMG' || imagen.dataset.tmaReintento) return;
    const alternativa = imagen.dataset.tmaFotoAlternativa;
    const tarjeta = imagen.closest('.tma-pieza');
    const marco = tarjeta?.closest('.tma-categoria')?.querySelector('iframe');
    const familia = marco && new URL(marco.src).searchParams.get('familiaTienda');
    if (!alternativa && !familia) return;
    if (imagen.src.includes('#tma-ref-')) return;
    imagen.dataset.tmaReintento = 'sí';
    imagen.src = alternativa || referencia(familia, tarjeta.querySelector('h3')?.textContent);
  }, true);
})(globalThis);
