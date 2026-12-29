import {createHash} from 'node:crypto';

// La misma representación se verifica en la página y en el control de Ads.
export function firma(p,d) {
  return createHash('sha256').update(JSON.stringify([p,d||{}].map(o=>Object.keys(o).sort().map(k=>[k,o[k]])))).digest('hex');
}
export function consejo(id) {
  return ({
    diferenciales:'Compara el paso, la capacidad y la posición del eje antes de elegir.',
    motores:'Revisa modelo, potencia y CPL cuando aparezcan en la ficha.',
    cofres:'Confirma el modelo, el año y la forma de los faros de tu unidad.',
    turbos:'Compara el número de parte del turbo y la versión del motor.',
    compresores:'Confirma el número de parte, el montaje y si se requiere casco a cambio.',
    cabinas:'Compara la configuración, el año y si lleva dormitorio.',
    transmisiones:'Compara el código completo de la placa y el número de velocidades.',
    arboles:'Confirma la terminación y la versión del motor.',
    puertas:'Verifica el modelo y el lado que necesitas, piloto o copiloto.',
    inyectores:'Confirma la referencia del inyector y el modelo de motor.'
  })[id] || 'Compara la referencia y confirma con ventas qué incluye la pieza.';
}
export function comercial(g) {
  const datos = new Map(g.specs);
  const titulo = g.titulo.replace(/(Diferencial .*? )([0-9]+\/[0-9]+)/,'$1paso $2');
  const extra = ['modelo','suspension','condicion'].map(k=>datos.get(k))
    .filter(v=>v && !v.includes(' · ') && !g.titulo.toLowerCase().includes(v.toLowerCase()) && v.length<=32);
  if(g.familia.id==='diferenciales' && extra[0]===datos.get('modelo')) extra.shift();
  return [titulo,...new Set(extra)].join(' · ');
}
