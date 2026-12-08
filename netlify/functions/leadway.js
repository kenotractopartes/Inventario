// ============================================================
// PUENTE ENTRE EL INVENTARIO Y LEADWAY  ·  Tracto Partes Magaña
// ============================================================
// Por qué existe: el token de la API de Leadway NO puede vivir en el HTML del
// inventario, porque ahí lo ve cualquiera que abra el código fuente. Aquí sí
// puede: Netlify lo guarda como variable de entorno y nunca sale al navegador.
//
// Quién puede usarla: solo alguien con sesión iniciada en el Firebase del
// inventario Y cuyo correo esté en la lista de permitidos. El código de este
// archivo es público (vive en el repo), así que el candado NO es que nadie
// sepa cómo llamarla, sino que hay que traer una sesión válida.
//
// FASE 1 (hoy): solo LEER. No modifica ni borra nada en la tienda.
// ============================================================

const LEADWAY_BASE = 'https://services.leadconnectorhq.com';
const LEADWAY_VERSION = '2021-07-28';

// Solo se aceptan llamadas desde la app real. Evita que otra página use la
// sesión del navegador de Raúl para pegarle a esto sin que él se entere.
const ORIGENES_OK = [
  'https://fotonas.tractopartes.com',
  'https://kenotractopartes.github.io',
  'http://localhost:8899'
];

function cors(origen) {
  const permitido = ORIGENES_OK.includes(origen) ? origen : ORIGENES_OK[0];
  return {
    'Access-Control-Allow-Origin': permitido,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8'
  };
}

function respuesta(codigo, cuerpo, origen) {
  return { statusCode: codigo, headers: cors(origen), body: JSON.stringify(cuerpo) };
}

// Verifica contra Google que la sesión del inventario sea de verdad, y que el
// correo esté autorizado. Si esto falla, no se toca la tienda.
async function verificarSesion(idToken) {
  const apiKey = process.env.FIREBASE_API_KEY;
  if (!apiKey) return { ok: false, motivo: 'Falta configurar FIREBASE_API_KEY en Netlify' };
  if (!idToken) return { ok: false, motivo: 'No mandaste sesión' };

  const r = await fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(apiKey),
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }) }
  );
  if (!r.ok) return { ok: false, motivo: 'Sesión inválida o vencida — vuelve a entrar al inventario' };

  const data = await r.json();
  const usuario = (data.users || [])[0];
  if (!usuario) return { ok: false, motivo: 'Sesión inválida' };

  const permitidos = String(process.env.EMAILS_PERMITIDOS || '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const correo = String(usuario.email || '').toLowerCase();
  if (permitidos.length && !permitidos.includes(correo)) {
    return { ok: false, motivo: 'Tu cuenta no tiene permiso para tocar la tienda' };
  }
  return { ok: true, correo };
}

// Llamada a la API de Leadway con los headers que pide su documentación.
// Leadway a veces manda el total como número y a veces como objeto
// ({total: 272}). Esto lo deja siempre en número, o null si no vino.
function _total(r) {
  if (r == null) return null;
  const t = r.total;
  if (typeof t === 'number') return t;
  if (t && typeof t === 'object') {
    const n = t.total != null ? t.total : t.count;
    return typeof n === 'number' ? n : null;
  }
  return null;
}

async function leadway(ruta, opciones = {}) {
  const token = process.env.LEADWAY_TOKEN;
  if (!token) throw new Error('Falta configurar LEADWAY_TOKEN en Netlify');
  const r = await fetch(LEADWAY_BASE + ruta, {
    ...opciones,
    headers: {
      'Authorization': 'Bearer ' + token,
      'Version': LEADWAY_VERSION,
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      ...(opciones.headers || {})
    }
  });
  const texto = await r.text();
  let cuerpo;
  try { cuerpo = texto ? JSON.parse(texto) : {}; } catch (e) { cuerpo = { crudo: texto }; }
  if (!r.ok) {
    const err = new Error('Leadway respondió ' + r.status);
    err.codigo = r.status;
    err.detalle = cuerpo;
    throw err;
  }
  return cuerpo;
}

exports.handler = async (event) => {
  const origen = event.headers.origin || event.headers.Origin || '';

  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(origen), body: '' };
  if (event.httpMethod !== 'POST') return respuesta(405, { error: 'Solo POST' }, origen);

  let peticion;
  try { peticion = JSON.parse(event.body || '{}'); }
  catch (e) { return respuesta(400, { error: 'No se entendió la petición' }, origen); }

  const sesion = await verificarSesion(peticion.idToken);
  if (!sesion.ok) return respuesta(401, { error: sesion.motivo }, origen);

  const locationId = process.env.LEADWAY_LOCATION_ID;
  if (!locationId) return respuesta(500, { error: 'Falta configurar LEADWAY_LOCATION_ID en Netlify' }, origen);

  try {
    switch (peticion.accion) {

      // Prueba de vida: confirma que el token sirve y cuántos productos hay.
      case 'ping': {
        const r = await leadway('/products/?locationId=' + encodeURIComponent(locationId) + '&limit=1');
        return respuesta(200, {
          ok: true,
          correo: sesion.correo,
          totalProductos: (_total(r) != null ? _total(r) : (r.products || []).length),
          mensaje: 'Conexión con Leadway funcionando'
        }, origen);
      }

      // Trae los productos de la tienda (paginado, solo lectura).
      case 'listar': {
        const limite = Math.min(Number(peticion.limite) || 100, 100);
        const salto = Number(peticion.salto) || 0;
        const r = await leadway('/products/?locationId=' + encodeURIComponent(locationId) +
          '&limit=' + limite + '&offset=' + salto);
        const productos = (r.products || []).map(p => ({
          id: p._id || p.id,
          nombre: p.name,
          handle: p.slug || p.handle || '',
          enTienda: p.availableInStore,
          conIva: !!p.isTaxesEnabled,
          // OJO: el LISTADO de Leadway no siempre incluye "medias" (el detalle
          // sí). Si no viene, la portada ("image") al menos dice que hay algo.
          fotos: Array.isArray(p.medias) ? p.medias.length : (p.image ? 1 : 0),
          actualizado: p.updatedAt
        }));
        return respuesta(200, { ok: true, total: _total(r), productos }, origen);
      }

      // Devuelve el producto tal cual lo manda Leadway. Sirve para ver qué
      // campos trae de verdad antes de escribir la parte que modifica.
      case 'ver': {
        if (!peticion.productoId) return respuesta(400, { error: 'Falta el id del producto' }, origen);
        const r = await leadway('/products/' + encodeURIComponent(peticion.productoId) +
          '?locationId=' + encodeURIComponent(locationId));
        return respuesta(200, { ok: true, producto: r }, origen);
      }

      // ── DE AQUÍ PARA ABAJO SÍ MODIFICA LA TIENDA ────────────────────────
      // Todas trabajan sobre UN producto a la vez y devuelven qué cambió, para
      // que la app pueda enseñarlo antes y después. Nada actúa en lote a ciegas.

      // Le pega el IVA a un producto. Es lo que el CSV no puede mandar y que
      // hoy se palomea a mano; sin esto los productos nuevos se venden sin IVA.
      case 'ponerIva': {
        if (!peticion.productoId) return respuesta(400, { error: 'Falta el id del producto' }, origen);
        const taxId = process.env.LEADWAY_TAX_ID;
        if (!taxId) return respuesta(500, { error: 'Falta configurar LEADWAY_TAX_ID en Netlify' }, origen);

        const antes = await leadway('/products/' + encodeURIComponent(peticion.productoId) +
          '?locationId=' + encodeURIComponent(locationId));
        if (antes.isTaxesEnabled && (antes.taxes || []).includes(taxId)) {
          return respuesta(200, { ok: true, sinCambios: true, nombre: antes.name,
            mensaje: 'Ese producto ya tenía el IVA puesto' }, origen);
        }
        // Leadway pide el objeto completo en el PUT: si solo mandas el campo
        // que cambia, borra lo demás. Por eso se manda lo que ya tenía + el IVA.
        const r = await leadway('/products/' + encodeURIComponent(peticion.productoId), {
          method: 'PUT',
          body: JSON.stringify({
            locationId,
            name: antes.name,
            description: antes.description,
            productType: antes.productType,
            availableInStore: antes.availableInStore,
            medias: antes.medias,
            variants: antes.variants,
            collectionIds: antes.collectionIds,
            seo: antes.seo,
            slug: antes.slug,
            // false = "el precio NO incluye la tasa", puesto a fuerzas y no
            // heredado de la configuración global. Los 271 productos viejos
            // están así; si este quedara en "según la global", cambiaría solo
            // el día que alguien toque esa configuración y quedarían dos
            // comportamientos distintos en la misma tienda.
            taxInclusive: false,
            isTaxesEnabled: true,
            taxes: [taxId]
          })
        });
        return respuesta(200, { ok: true, nombre: antes.name,
          ivaAntes: !!antes.isTaxesEnabled, ivaAhora: !!r.isTaxesEnabled }, origen);
      }

      // Una venta sólo agota una ficha individual identificada con el inventario.
      case 'agotarUnidad': {
        const patio = require('../lib/patio');
        const unidad = patio.unidades.find(u => u.pieza === peticion.piezaId);
        const stock = await patio.corte();
        if (!unidad) {
          if (!/^tpm-[a-z0-9-]{1,140}$/.test(peticion.slug || '')) return respuesta(200,{ok:true,pendiente:true},origen);
          const opciones = (await patio.heredadas(leadway, locationId)).filter(p=>p.slug===peticion.slug);
          if (opciones.length !== 1) return respuesta(200,{ok:true,pendiente:true},origen);
          const estado = await patio.conciliarHeredada(leadway,locationId,stock,opciones[0],peticion.piezaId);
          return respuesta(200,{ok:true,...estado},origen);
        }
        await patio.conciliarUnidad(leadway, locationId, stock, unidad);
        return respuesta(200,{ok:true},origen);
      }

      // Saca un producto de la tienda cuando la pieza ya se vendió. NO lo
      // borra: queda guardado por si vuelve a entrar una igual.
      case 'bajarDeTienda': {
        if (!peticion.productoId) return respuesta(400, { error: 'Falta el id del producto' }, origen);
        const antes = await leadway('/products/' + encodeURIComponent(peticion.productoId) +
          '?locationId=' + encodeURIComponent(locationId));
        if (antes.availableInStore === false) {
          return respuesta(200, { ok: true, sinCambios: true, nombre: antes.name,
            mensaje: 'Ese producto ya estaba fuera de la tienda' }, origen);
        }
        const r = await leadway('/products/' + encodeURIComponent(peticion.productoId), {
          method: 'PUT',
          body: JSON.stringify({
            locationId,
            name: antes.name,
            description: antes.description,
            productType: antes.productType,
            medias: antes.medias,
            variants: antes.variants,
            collectionIds: antes.collectionIds,
            seo: antes.seo,
            slug: antes.slug,
            taxInclusive: antes.taxInclusive,
            isTaxesEnabled: antes.isTaxesEnabled,
            taxes: antes.taxes,
            availableInStore: false
          })
        });
        return respuesta(200, { ok: true, nombre: antes.name,
          enTiendaAntes: antes.availableInStore, enTiendaAhora: r.availableInStore }, origen);
      }

      // Busca un producto por su slug (el "tpm-0189" que le ponemos). Sirve
      // para encontrar en Leadway la pieza que se acaba de vender en el patio.
      case 'buscarPorSlug': {
        if (!peticion.slug) return respuesta(400, { error: 'Falta el slug' }, origen);
        const objetivo = String(peticion.slug).toLowerCase();
        let salto = 0, encontrado = null;
        // La API pagina de 100 en 100; se recorre hasta hallarlo o acabarse.
        for (let vuelta = 0; vuelta < 20 && !encontrado; vuelta++) {
          const r = await leadway('/products/?locationId=' + encodeURIComponent(locationId) +
            '&limit=100&offset=' + salto);
          const lote = r.products || [];
          if (!lote.length) break;
          encontrado = lote.find(p => String(p.slug || '').toLowerCase() === objetivo) || null;
          salto += lote.length;
          const tot = _total(r);
          if (tot != null && salto >= tot) break;
        }
        return respuesta(200, {
          ok: true,
          encontrado: !!encontrado,
          producto: encontrado ? {
            id: encontrado._id || encontrado.id,
            nombre: encontrado.name,
            slug: encontrado.slug,
            enTienda: encontrado.availableInStore,
            conIva: !!encontrado.isTaxesEnabled
          } : null
        }, origen);
      }

      // Diagnóstico de la paginación: recorre TODA la tienda y reporta cuántos
      // productos DISTINTOS logró ver. Si la API ignorara el "offset", siempre
      // devolvería los mismos y aquí se notaría (únicos << total).
      case 'listarSlugs': {
        let salto = 0, vueltas = 0;
        const vistos = new Map();
        let totalDicho = null;
        for (; vueltas < 30; vueltas++) {
          const r = await leadway('/products/?locationId=' + encodeURIComponent(locationId) +
            '&limit=100&offset=' + salto);
          if (totalDicho === null) totalDicho = _total(r);
          const lote = r.products || [];
          if (!lote.length) break;
          lote.forEach(p => {
            const id = p._id || p.id;
            if (!vistos.has(id)) vistos.set(id, { slug: p.slug || '', nombre: p.name || '' });
          });
          salto += lote.length;
          if (totalDicho != null && salto >= totalDicho) break;
        }
        const todos = Array.from(vistos.values());
        return respuesta(200, {
          ok: true,
          totalQueDiceLaApi: totalDicho,
          productosDistintosVistos: todos.length,
          vueltas: vueltas + 1,
          paginacionSospechosa: (totalDicho != null && todos.length < totalDicho),
          slugsTpm: todos.filter(x => /^tpm-/i.test(x.slug)).map(x => x.slug + '  →  ' + x.nombre),
          muestraDeSlugs: todos.slice(0, 15).map(x => x.slug)
        }, origen);
      }

      // Descarga UNA foto de la tienda y la devuelve en base64. Existe porque
      // el navegador no puede bajar imágenes del CDN de Leadway directamente
      // (CORS); esta función sí. La app la usa para copiar al inventario las
      // fotos que solo existen en la página web.
      case 'traerFoto': {
        let urlFoto;
        try { urlFoto = new URL(String(peticion.url || '')); }
        catch (e) { return respuesta(400, { error: 'URL inválida' }, origen); }
        // Solo los servidores de fotos de Leadway/GoHighLevel. Sin esta lista,
        // esto sería un descargador abierto de cualquier cosa de internet.
        const HOSTS_OK = ['assets.cdn.filesafe.space', 'images.leadconnectorhq.com', 'storage.googleapis.com', 'cdn.filesafe.space'];
        if (!HOSTS_OK.includes(urlFoto.host)) {
          return respuesta(400, { error: 'Solo se pueden traer fotos de la tienda (' + urlFoto.host + ' no está permitido)' }, origen);
        }
        const rf = await fetch(urlFoto.href);
        if (!rf.ok) return respuesta(502, { error: 'No se pudo descargar la foto (respondió ' + rf.status + ')' }, origen);
        const buf = Buffer.from(await rf.arrayBuffer());
        // Netlify no deja responder más de ~6MB; en base64 crece un tercio.
        if (buf.length > 4.2 * 1024 * 1024) {
          return respuesta(413, { error: 'Esa foto pesa demasiado para traerla por aquí. Descárgala de Leadway y súbela a mano.' }, origen);
        }
        return respuesta(200, {
          ok: true,
          base64: buf.toString('base64'),
          tipo: rf.headers.get('content-type') || 'image/jpeg',
          kb: Math.round(buf.length / 1024)
        }, origen);
      }

      default:
        return respuesta(400, { error: 'Acción desconocida: ' + peticion.accion }, origen);
    }
  } catch (e) {
    return respuesta(502, {
      error: e.message || 'Falló la llamada a Leadway',
      codigo: e.codigo || null,
      detalle: e.detalle || null
    }, origen);
  }
};

exports.leadway = leadway;
