;(()=>{
function candidatos(pieza,items){
 const normal=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const palabras=pieza.toLowerCase().split(/\s+/).map(normal).filter(s=>s.length>1&&!['de','para','del','con','una','un'].includes(s))
 return palabras.length?items.filter(i=>{
  const t=normal([i.familia,i.titulo,i.tipo,i.marca,i.modelo,i.motor,i.condicion].join(' '))
  return palabras.every(p=>t.includes(p))
 }):[]
}
 if(!window.firebase||!firebase.apps.length)return
 const auth=firebase.auth()
 const crear=(tag,texto='')=>{const n=document.createElement(tag);n.textContent=texto;return n}
 const boton=(titulo,fn)=>{const b=crear('button',titulo);b.type='button';b.onclick=fn;b.style.cssText='background:#164d54;color:white;border:0;border-radius:7px;padding:10px 12px;cursor:pointer;margin:4px;font:600 14px system-ui';return b}
 let detener=()=>{}
 auth.onAuthStateChanged(user=>{
  detener()
  if(!user)return
  let activo=true,ocupado=false,stock=null,conectado=false,autorizado=false,fallo=false,puedeCerrar=false
  const vigente=()=>activo&&auth.currentUser?.uid===user.uid
  const salidas=document.querySelector('body>nav button[data-view="salidas"]')
  const vista=document.getElementById('view-salidas')
  if(!salidas||!vista||typeof showView!=='function')return
  const datos=new Map(),panel=crear('section'),lista=crear('div'),aviso=crear('p')
  const inicio=crear('button','📋 Solicitudes')
  inicio.type='button';inicio.dataset.view='solicitudes'
  inicio.onclick=()=>{if(vigente()&&autorizado){showView('solicitudes');pintar();actualizar()}}
  panel.id='view-solicitudes';panel.className='view'
  const visible=()=>panel.classList.contains('active')
  const observador=new MutationObserver(()=>{if(!visible()){lista.replaceChildren();buscar.value=''}})
  const estilo=crear('style',`
   #view-solicitudes{color:#193f40;font:15px/1.45 system-ui}
   #view-solicitudes .controles{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
   #view-solicitudes :is(input,select){width:auto;min-width:0;max-width:100%;border:1px solid #aecac6;border-radius:8px;background:white;color:#163e42;padding:10px;font:inherit}
   #view-solicitudes input{flex:1 1 240px}
   #view-solicitudes table{width:100%;table-layout:fixed;background:white;border-collapse:collapse;display:table}
   #view-solicitudes :is(th,td){text-align:left;white-space:normal;overflow-wrap:anywhere;padding:12px 10px;border-bottom:1px solid #dce7e4;vertical-align:top;color:#163e42;font:inherit}
   #view-solicitudes th{background:#e1f2eb;font-weight:700;position:static}
   #view-solicitudes th:first-child{width:27%}
   #view-solicitudes th:last-child{width:24%}
   #view-solicitudes small{display:block;font-size:13px;color:#516968;margin-top:4px}
   #view-solicitudes summary{cursor:pointer;color:#006a60;font-weight:600}
   #view-solicitudes button{max-width:100%;white-space:normal}
   #view-solicitudes img{display:block;max-height:220px;object-fit:contain}
   @media(max-width:960px){
    #view-solicitudes :is(table,tbody,tr){display:block;width:100%;background:none}
    #view-solicitudes thead{position:absolute;clip-path:inset(100%);width:1px;height:1px;overflow:hidden}
    #view-solicitudes tr{background:white;border:1px solid #dce7e4;border-radius:12px;margin-bottom:12px}
    #view-solicitudes td{display:block;width:auto;padding:9px 14px;border:none}
    #view-solicitudes td:before{content:attr(data-titulo);display:block;font-size:12px;font-weight:700;color:#55726d}
   }
  `)
  const controles=crear('div'),buscar=crear('input'),filtro=crear('select')
  controles.className='controles'
  buscar.type='search';buscar.placeholder='Buscar pieza o folio';buscar.setAttribute('aria-label',buscar.placeholder)
  filtro.setAttribute('aria-label','Seguimiento')
  filtro.add(new Option('Pendientes','pendiente'));filtro.add(new Option('Atendidas','cerrada'));filtro.add(new Option('Todas',''))
  buscar.oninput=pintar;filtro.onchange=pintar
  aviso.setAttribute('role','status')
  controles.append(buscar,filtro,boton('Actualizar',()=>actualizar()))
  panel.append(estilo,crear('h2','Solicitudes de piezas'),controles,aviso,lista)
  const ref=firebase.database().ref('catalogo_disponible')
  const cambio=s=>{stock=s.val()?.piezas||null;pintar()}
  const sinStock=()=>{stock=null;pintar()}
  async function api(accion,extra={}){
   const token=await user.getIdToken()
   if(!vigente())throw Error()
   const r=await fetch('https://gleaming-dolphin-832596.netlify.app/.netlify/functions/solicitudes',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({accion,...extra}),redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
   if(r.status===403||r.status===401){limpiar();throw Error()}
   if(!r.ok)throw Error()
   const obj=await r.json()
   if(!vigente())throw Error()
   return obj
  }
  function pintar(){
   if(!vigente()||!autorizado)return
   const items=Object.entries(stock||{}).map(([id,x])=>({...x,_id:id}))
   const todas=[...datos.values()]
   const pendientes=todas.filter(x=>x.situacion==='pendiente').length
   inicio.textContent='📋 Solicitudes'+(pendientes?' ('+pendientes+')':'')+(fallo?' ⚠':'')
   if(!visible())return
   const normal=v=>v.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
   const q=normal(buscar.value.trim())
   const filas=todas.filter(x=>(!filtro.value||x.situacion===filtro.value)&&normal([x.pieza,x.folio].join(' ')).includes(q)).sort((a,b)=>b.fecha.localeCompare(a.fecha))
   aviso.textContent=[fallo?'Lectura incompleta. Vuelve a actualizar.':'',!stock?'Sin lectura de existencias.':'',filas.length?filas.length+' de '+todas.length+' · Confirma la compatibilidad antes de contactar.':q?'Sin resultados para esta búsqueda.':filtro.value==='pendiente'?'Sin solicitudes pendientes.':'Sin solicitudes en esta vista.'].filter(Boolean).join(' ')
   lista.replaceChildren()
   if(!filas.length)return
   const tabla=crear('table'),titulos=['Pieza y folio','Fecha','Inventario','Seguimiento','Contacto']
   tabla.setAttribute('aria-label','Solicitudes de piezas')
   const cabecera=tabla.createTHead().insertRow(),cuerpo=tabla.createTBody()
   for(const titulo of titulos){const th=crear('th',titulo);th.scope='col';cabecera.append(th)}
   lista.append(tabla)
   filas.forEach(x=>{
    const fila=cuerpo.insertRow()
    const [pieza,fecha,stockCelda,situacion,caja]=titulos.map(t=>{const c=fila.insertCell();c.dataset.titulo=t;return c})
    pieza.append(crear('strong',x.pieza),crear('small',x.folio))
    fecha.append(crear('span',new Date(x.fecha).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Monterrey'})))
    situacion.append(crear('strong',x.situacion==='cerrada'?'Atendida':'Pendiente'))
    const candidatosVisibles=candidatos(x.pieza,items),detalle=crear('details')
    if(candidatosVisibles.length){
     detalle.append(crear('summary','Posibles coincidencias ('+candidatosVisibles.length+')'))
     stockCelda.append(detalle)
    }else stockCelda.textContent=stock?'Sin coincidencias':'Sin lectura'
    for(const m of candidatosVisibles.slice(0,8)){
     const link=crear('a',m.titulo||m.modelo||m.familia)
     link.style.display='block';link.href='/catalogo.html?pieza='+encodeURIComponent(m._id)+'#'+encodeURIComponent(m.familia)
     link.target='_blank';link.rel='noopener noreferrer';detalle.append(link)
    }
    const contacto=crear('div')
    caja.append(boton('Ver WhatsApp y foto',async()=>{
     try{
      const d=await api('contacto',{clave:x.clave})
      if(!caja.isConnected||!visible())return
      contacto.replaceChildren(crear('p',d.whatsapp))
      if(d.foto){const img=crear('img');img.src='data:image/jpeg;base64,'+d.foto;img.alt='Foto de la solicitud';img.style.maxWidth='100%';contacto.append(img)}
      contacto.append(boton('Preparar respuesta',()=>{
       if(vigente()&&confirm('¿Abrir WhatsApp para revisar la respuesta antes de enviarla?'))window.open('https://wa.me/52'+d.whatsapp+'?text='+encodeURIComponent('Hola, somos Tractopartes Magaña. Te contactamos por tu solicitud de '+x.pieza+'.'),'_blank','noopener,noreferrer')
      }))
     }catch{contacto.textContent='No se pudo consultar el contacto.'}
    }),contacto)
    if(puedeCerrar&&x.situacion==='pendiente')situacion.append(boton('Marcar atendida',async()=>{
     if(!confirm('¿Quitar esta solicitud de pendientes? El registro se conserva.'))return
     try{await api('cerrar',{clave:x.clave});x.situacion='cerrada';pintar()}catch{aviso.textContent='No se pudo confirmar el cambio.'}
    }))
   })
  }
  async function actualizar(){
   if(!vigente()||ocupado||document.hidden)return
   ocupado=true
   try{
    let mas
    for(let i=0;i<5;i++){
     const r=await api('lista',{conocidas:[...datos.values()].map(x=>x.etag)})
     puedeCerrar=r.puedeCerrar===true || (r.puedeCerrar===undefined&&typeof esCuentaIrvin==="function"&&!esCuentaIrvin(user))
     const vigentes=new Set(r.vigentes)
     for(const k of datos.keys())if(!vigentes.has(k))datos.delete(k)
     for(const f of r.fichas)datos.set(f.clave,f)
     mas=r.mas
     if(!mas)break
    }
    fallo=!!mas
    if(!autorizado){autorizado=true;salidas.after(inicio);vista.after(panel);observador.observe(panel,{attributes:true,attributeFilter:['class']});ref.on('value',cambio,sinStock);conectado=true}
   }catch{fallo=true}
   finally{ocupado=false;pintar()}
  }
  const timer=setInterval(actualizar,180000)
  document.addEventListener('visibilitychange',actualizar)
  window.addEventListener('online',actualizar)
  function limpiar(){
   activo=false;observador.disconnect();if(visible())showView('camiones');clearInterval(timer);datos.clear();inicio.remove();panel.remove()
   if(conectado)ref.off('value',cambio)
   document.removeEventListener('visibilitychange',actualizar)
   window.removeEventListener('online',actualizar)
  }
  detener=limpiar;actualizar()
 })
})()
