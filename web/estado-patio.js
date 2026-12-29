;(()=>{
  const ficha=document.querySelector('article[data-patio]');
  if(!ficha)return;
  const base='https://inventario-julio-26-default-rtdb.firebaseio.com/';
  const aviso=ficha.querySelector('[data-estado]'),enlace=ficha.querySelector('.live');
  const original=new URL(enlace.href);
  async function leer(ruta){
    const r=await fetch(base+ruta+'.json',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)});
    if(!r.ok)throw Error();
    return r.json();
  }
  async function coincide(stock,[id,firma]){
    const p=stock.piezas?.[id];
    if(!p)return false;
    const d=stock.detalles?.porPieza?.[id]||{};
    const datos=JSON.stringify([p,d].map(o=>Object.keys(o).sort().map(k=>[k,o[k]])));
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(datos));
    return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')===firma;
  }
  async function precio(id,pieza){
    if(!/^[a-z0-9_-]{1,120}$/i.test(id))return;
    const f=await leer('fichas_publicas/'+id);
    if(f?.web===true&&!f.vendida&&!f.apartada&&!f.desarmado&&f.familia===pieza.familia&&f.titulo===pieza.titulo&&
        Number.isFinite(f.precioWeb)&&f.precioWeb>0){
      aviso.textContent+=' Precio web del ejemplar enlazado: '+f.precioWeb.toLocaleString('es-MX',{style:'currency',currency:'MXN'})+' MXN.';
    }
  }
  let ocupada=false,anterior;
  async function revisar(){
    if(ocupada)return;
    ocupada=true;
    const url=new URL(original);
    url.search='';
    enlace.href=url.href;
    enlace.textContent='Ver la categoría en vivo →';
    aviso.textContent='Confirma existencias con ventas.';
    try{
      const vigente=anterior && anterior.revision===await leer('inventario_patio/_ts');
      const stock=vigente?anterior:await leer('catalogo_disponible');
      if(stock?.version!==2||!Number.isSafeInteger(stock.revision)||stock.revision<=0||
         (!vigente&&stock.revision!==await leer('inventario_patio/_ts'))||
         Object.keys(stock.piezas||{}).length!==stock.total||
         (stock.total&&stock.detalles?.revision!==stock.revision))return;
      anterior=stock;
      const lista=JSON.parse(ficha.dataset.patio);
      const validos=await Promise.all(lista.map(par=>coincide(stock,par)));
      const ids=lista.filter((_,i)=>validos[i]).map(x=>x[0]);
      const mismo=ids.includes(ficha.dataset.ejemplar);
      aviso.textContent=ids.length?'Modelo en patio · Confirma el ejemplar con ventas.':'Esta referencia requiere confirmación. Consulta otras opciones.';
      if(ids.length){
        const conPrecio=JSON.parse(ficha.dataset.precios).filter(id=>ids.includes(id));
        const elegido=mismo?ficha.dataset.ejemplar:conPrecio[0]||ids[0];
        url.searchParams.set('pieza',elegido);
        enlace.href=url.href;
        enlace.textContent='Ver modelo en el catálogo en vivo →';
      }
      const elegido=url.searchParams.get('pieza');
      if(!mismo&&ficha.querySelector('figure img'))ficha.querySelector('figcaption').textContent='Imagen de referencia · Solicita fotos actuales.';
      if(elegido&&JSON.parse(ficha.dataset.precios).includes(elegido))await precio(elegido,stock.piezas[elegido]);
    }catch{ /* Queda la consulta manual. */ }
    finally{ocupada=false;}
  }
  revisar();
  window.addEventListener('pageshow',e=>{if(e.persisted)revisar()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)revisar()});
})();
