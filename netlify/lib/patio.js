const db = 'https://inventario-julio-26-default-rtdb.firebaseio.com';
async function leer(ruta) {
  const r = await fetch(db + '/' + ruta + '.json', {cache:'no-store', signal:AbortSignal.timeout(5500)});
  if (!r.ok) throw Error('No se pudo confirmar el inventario: ' + r.status);
  return r.json();
}
async function corte() {
  const s = await leer('catalogo_disponible');
  if (!s || s.version !== 2 || !Number.isSafeInteger(s.revision) || s.revision <= 0 ||
      !Number.isSafeInteger(s.total) || s.total < 0 || (s.total > 0 && !s.piezas) ||
      Object.keys(s.piezas || {}).length !== s.total || Object.values(s.piezas || {}).some(p => !p?.familia || !p.titulo))
    throw Error('Corte de patio incompleto');
  await confirmar(s.revision);
  return {...s,piezas:s.piezas || {}};
}
async function confirmar(revision) {
  if (await leer('inventario_patio/_ts') !== revision) throw Error('Cambió la revisión del patio');
}
async function agotar(api, locationId, priceId) {
  const r = await api('/products/inventory', {method:'POST', body:JSON.stringify({
    altType:'location',altId:locationId,items:[{priceId,availableQuantity:0,allowOutOfStockPurchases:false}]
  })});
  if (r.status !== true) throw Error('Leadway no confirmó la actualización de inventario');
}
// Sólo unidades identificadas por separado. Una compra online puede llegar antes
// de la baja en patio, por eso nunca reponemos una unidad por repetir la lectura.
const unidades = [
  {pieza:'pza_1790967059518_0tk1m_0', producto:'69c57a19013ae34f5634da3a', precio:'69c57a19013ae3066134da3f', titulo:'Motor: ISX15'},
  {pieza:'pza_1796408309394_vx9c5_0', producto:'6b12fd55594efff123e7772c', precio:'6b12fd55594efff123e77744', titulo:'Motor: ISL 9'}
];
async function conciliarUnidad(api, locationId, stock, u) {
  if (stock.piezas[u.pieza]?.familia === 'motores' && stock.piezas[u.pieza].titulo === u.titulo) return;
  const precio = await api('/products/'+u.producto+'/price/'+u.precio+'?locationId='+encodeURIComponent(locationId));
  if (precio._id !== u.precio || precio.product !== u.producto || precio.trackInventory !== true)
    throw Error('Variante no confirmada');
  if (precio.availableQuantity === 0 && !precio.allowOutOfStockPurchases) return;
  await confirmar(stock.revision);
  await agotar(api,locationId,u.precio);
}
function idDeFicha(producto) {
  const urls = [...String(producto.description || '').matchAll(/\bhref=["']https:\/\/fotonas\.tractopartes\.com\/motor\.html\?id=([A-Za-z0-9_-]{1,120})["']/gi)];
  const ids = [...new Set(urls.map(x=>x[1]))];
  return ids.length === 1 ? ids[0] : null;
}
async function heredadas(api,loc) {
  const lista=[], vistos=new Set();
  for(let offset=0;offset<5000;offset+=100) {
    const r=await api('/products/?locationId='+encodeURIComponent(loc)+'&limit=100&offset='+offset);
    if(!Array.isArray(r.products)) throw Error('Falta la lista de productos');
    for(const p of r.products) {
      if(!p._id || vistos.has(p._id)) throw Error('Paginación de productos incompleta');
      vistos.add(p._id);
      if(/^tpm-/.test(p.slug || '')) lista.push(p);
    }
    if(r.products.length<100) return lista;
  }
  throw Error('Catálogo mayor que el recorrido completo');
}
async function conciliarHeredada(api,loc,stock,referencia,idEsperado) {
  const query='?locationId='+encodeURIComponent(loc);
  const p=await api('/products/'+encodeURIComponent(referencia._id)+query);
  const id=idDeFicha(p);
  if(!id || p._id!==referencia._id || p.slug!==referencia.slug || (idEsperado && id!==idEsperado))
    return {pendiente:true};
  if(stock.piezas[id]) return {enPatio:true};
  const ficha=await leer('fichas_publicas/'+id);
  if(!ficha?.familia) return {pendiente:true};
  // La importación anterior agrupaba estas familias por clave, no por ejemplar.
  if(['inyectores','arboles','transmisiones'].includes(ficha.familia)){
    if(!ficha.modelKey) return {pendiente:true};
    if(Object.values(stock.piezas).some(x=>x.modelKey===ficha.modelKey)) return {enPatio:true};
  }
  const r=await api('/products/'+p._id+'/price'+query+'&limit=2');
  const precios=r.prices;
  if(!Array.isArray(precios) || precios.length!==1 || precios[0].product!==p._id ||
     !/^[0-9a-f]{24}$/.test(precios[0]._id) || precios[0].trackInventory!==true) return {pendiente:true};
  if(precios[0].availableQuantity!==0 || precios[0].allowOutOfStockPurchases) {
    await confirmar(stock.revision);
    await agotar(api,loc,precios[0]._id);
  }
  return {agotada:true};
}
module.exports={corte,confirmar,agotar,unidades,conciliarUnidad,heredadas,conciliarHeredada,idDeFicha};
