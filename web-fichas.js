/* Revisión interna por pieza física. El corte contiene las variantes públicas verificadas. */
(function () {
  'use strict';
  const corte = window.WebFichasCorte;
  const variantes = new Map(corte.variants.map(v => [v.priceId, v]));
  const estados = {pendiente:'Por revisar', vinculada:'Vinculadas', descartada:'Descartadas'};
  let tab = 'pendiente', seleccion = '', precio = '', ocupada = false;
  let vista = null;
  const normal = v => String(v || '').trim().toLowerCase();
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const etiqueta = p => [p.folioInterno || p.id, p.modelo || p.familia].join(' · ');
  function sugerencia(p) {
    return corte.rules.find(r => r.family === p.familia && normal(r.model) === normal(p.modelo) &&
      (!r.brand || normal(r.brand) === normal(p.marca || p.camionMarca)));
  }
  function estado(decision) { return decision?.estado || 'pendiente'; }
  function disponibles(p) {
    const r = sugerencia(p);
    return r ? r.prices.map(id => variantes.get(id)).filter(Boolean) : [];
  }
  function leerFilas(piezas, revisiones) {
    return piezas.filter(p => p && (estado(revisiones[p.id]) !== 'pendiente' || (CatalogoStock.disponible(p) && sugerencia(p))));
  }
  // Firebase vuelve a ejecutar esta función con la versión más reciente ante escrituras simultáneas.
  function aplicar(raw, op) {
    if (!Array.isArray(raw?.piezas)) return;
    const pos = raw.piezas.findIndex(p => p?.id === op.id);
    if (pos < 0) return;
    const pieza = raw.piezas[pos];
    const revisiones = raw.revisionesFichasWeb || {};
    const actual = revisiones[pieza.id];
    if ((actual?.revision || '') !== op.anterior) return;
    const previa = estado(actual);
    if (op.estado === 'pendiente' ? previa === 'pendiente' : previa !== 'pendiente') return;
    if (op.estado !== 'pendiente' && (!CatalogoStock.disponible(pieza) || !sugerencia(pieza) ||
        sugerencia(pieza) !== op.regla)) return;
    const decision = {estado:op.estado, revision:op.revision};
    if (op.estado === 'vinculada') {
      const v = disponibles(pieza).find(v => v.priceId === op.precio);
      if (!v) return;
      Object.assign(decision, {productId:v.productId, priceId:v.priceId, nombre:v.name, variante:v.variant, url:v.url});
    }
    return {...raw, revisionesFichasWeb:{...revisiones, [pieza.id]:decision}, _ts:Math.max(Date.now(), Number(raw._ts || 0) + 1), _key:EDITOR_KEY, _origen:DEVICE_ID};
  }
  function mostrarDetalle(p, decision) {
    const r = sugerencia(p);
    const opts = disponibles(p);
    const v = tab === 'vinculada' ? {name:decision.nombre,variant:decision.variante,url:decision.url,priceId:decision.priceId}
      : (opts.find(v => v.priceId === precio) || opts[0]);
    precio = v?.priceId || '';
    vista = {id:p.id, anterior:decision?.revision || '', regla:r, precio};
    const link = v && /^https:\/\/tractopartes\.com\/detalle-producto\/product\/[a-zA-Z0-9_-]+$/.test(v.url)
      ? '<a href="'+esc(v.url)+'" target="_blank" rel="noopener">Ver ficha pública ↗</a>' : '';
    const selector = tab === 'pendiente' && opts.length > 1 ? '<label>Ficha para comparar<select id="wf-variante">'+opts.map(v =>
      '<option value="'+esc(v.priceId)+'" '+(precio===v.priceId?'selected':'')+'>'+esc(v.name)+'</option>').join('')+'</select></label>' : '';
    const botones = !esEditor() ? '<small>Acceso de consulta</small>' : tab === 'pendiente'
      ? '<button class="btn wf-save" data-accion="vinculada">Guardar vínculo</button><button class="btn" data-accion="descartada">Ninguna coincide</button>'
      : '<button class="btn" data-accion="pendiente">Volver a revisar</button>';
    return '<div class="wf-detail" tabindex="-1"><h4>Comparar con la tienda</h4>'+selector+
      '<div class="wf-compare"><div>Patio<b>'+esc(p.modelo || p.familia)+'</b>'+esc(p.folioInterno || p.id)+
      '<small>'+esc([p.marca || p.camionMarca,p.serie].filter(Boolean).join(' · '))+'</small><small>'+ (CatalogoStock.disponible(p)?'Disponible':'Fuera del catálogo disponible')+
      '</small></div><div>Tienda<b>'+esc(v?.name || 'Sin ficha propuesta')+'</b>'+esc(v?.variant || '')+'<small>'+link+'</small></div></div>'+
      (r ? '<p>'+esc(r.why)+'</p><p><b>Qué revisar</b><br>'+esc(r.check)+'</p>' : '')+
      '<div class="wf-actions">'+botones+'</div></div>';
  }
  function render() {
    const cont = document.getElementById('web-revision-lista');
    if (!cont) return;
    if (!fbListo || !_invSync.base || !firebase.auth().currentUser) {
      cont.textContent='Esperando la lectura compartida de Inventario…'; vista=null; return;
    }
    const revisiones = DATA.revisionesFichasWeb || {};
    const todas = leerFilas(DATA.piezas, revisiones);
    const filas = todas.filter(p => estado(revisiones[p.id]) === tab);
    const actual = filas.find(p => p.id === seleccion) || filas[0];
    if (seleccion !== actual?.id) precio='';
    seleccion=actual?.id || ''; vista=null;
    const barra = Object.entries(estados).map(([k,label]) => '<button class="btn" data-tab="'+k+'" aria-pressed="'+(k===tab)+'">'+label+' · '+todas.filter(p=>estado(revisiones[p.id])===k).length+'</button>').join('');
    const detalle = actual ? mostrarDetalle(actual, revisiones[actual.id]) : '';
    const scroll = cont.querySelector('.wf-rows')?.scrollTop || 0;
    cont.innerHTML='<div class="wf-tabs">'+barra+'</div><div class="wf-grid"><div class="wf-rows">'+(filas.map(p=>
      '<button class="wf-row" data-pieza="'+esc(p.id)+'" aria-current="'+(p===actual)+'"><b>'+esc(etiqueta(p))+'</b><small>'+esc(p.familia)+'</small></button>').join('') || '<p>Sin piezas en esta lista.</p>')+'</div>'+detalle+'</div>';
    cont.querySelector('.wf-rows').scrollTop=scroll;
    cont.querySelectorAll('[data-accion]').forEach(b=>b.disabled=ocupada);
  }
  function aviso(s){ document.getElementById('web-revision-aviso').textContent=s; }
  async function guardarDecision(estadoNuevo) {
    if (!vista || ocupada || !esEditor() || !firebase.auth().currentUser) return;
    if (!inventarioBaseLista() || !_catalogoConectado){aviso('Espera a que Inventario esté sincronizado y vuelve a intentar.');return;}
    const p=DATA.piezas.find(p=>p.id===vista.id);
    const v=variantes.get(vista.precio);
    const pregunta=estadoNuevo==='vinculada'?'¿Vincular '+etiqueta(p)+' con '+v.name+' · '+v.variant+'?':
      estadoNuevo==='descartada'?'¿Descartar las fichas propuestas para '+etiqueta(p)+'?':'¿Devolver '+etiqueta(p)+' a revisión para todo el equipo?';
    if (!confirm(pregunta)) return;
    const op={...vista, estado:estadoNuevo, revision:crypto.randomUUID()};
    ocupada=true;render();aviso('Guardando en Inventario…');
    try{
      const res=await fbRef.transaction(raw=>aplicar(raw,op),undefined,false);
      aviso(res.committed ? 'Revisión guardada para todo el equipo.' : 'La pieza o su revisión cambió. Revisa el estado actual antes de continuar.');
    }catch{aviso('Inventario no confirmó el guardado. Comprueba la conexión y el acceso de editor.');}
    finally{ocupada=false;render();}
  }
  document.addEventListener('click', e=>{
    const b=e.target.closest('#web-revision button');
    if(!b || ocupada)return;
    if(b.dataset.accion){guardarDecision(b.dataset.accion);return;}
    if(b.dataset.tab){tab=b.dataset.tab;seleccion='';}
    if(b.dataset.pieza){seleccion=b.dataset.pieza;precio='';}
    aviso('');render();
    if(b.dataset.pieza && window.matchMedia('(max-width:760px)').matches)document.querySelector('.wf-detail')?.focus();
  });
  document.addEventListener('change',e=>{if(e.target.id==='wf-variante'){precio=e.target.value;render();document.getElementById('wf-variante')?.focus();}});
  window.WebFichas={render};
  render();
})();
