import puente from './leadway.js';
import patio from '../lib/patio.js';
export const config = {schedule:'*/10 * * * *'};
export default async function () {
  const location = process.env.LEADWAY_LOCATION_ID;
  if (!location) throw Error('Falta la ubicación de la tienda');
  const stock = await patio.corte();
  await Promise.all(patio.unidades.map(u=>patio.conciliarUnidad(puente.leadway,location,stock,u)));
  for (const producto of await patio.heredadas(puente.leadway,location)) {
    const resultado = await patio.conciliarHeredada(puente.leadway,location,stock,producto);
    if (resultado.pendiente) console.warn('Variante sin relación verificable:',producto._id);
  }
  return new Response(null, {status:204});
}
