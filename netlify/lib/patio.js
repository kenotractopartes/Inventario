const db = 'https://inventario-julio-26-default-rtdb.firebaseio.com';
async function leer(ruta) {
  const r = await fetch(db + '/' + ruta + '.json', {cache:'no-store', signal:AbortSignal.timeout(5500)});
  if (!r.ok) throw Error('No se pudo confirmar el inventario: ' + r.status);
  return r.json();
}
async function corte() {
  const s = await leer('catalogo_disponible');
  if (!s || s.version !== 2 || !Number.isSafeInteger(s.revision) || s.revision <= 0 ||
      !Number.isSafeInteger(s.total) || s.total <= 0 || !s.piezas ||
      Object.keys(s.piezas).length !== s.total || Object.values(s.piezas).some(p => !p?.familia || !p.titulo))
    throw Error('Corte de patio incompleto');
  await confirmar(s.revision);
  return s;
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
module.exports={corte,confirmar,agotar,unidades,conciliarUnidad};
