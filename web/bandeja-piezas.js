;(()=>{
const estados='Aguascalientes|Baja California|Baja California Sur|Campeche|Coahuila|Colima|Chiapas|Chihuahua|Ciudad de México|Durango|Guanajuato|Guerrero|Hidalgo|Jalisco|Estado de México|Michoacán|Morelos|Nayarit|Nuevo León|Oaxaca|Puebla|Querétaro|Quintana Roo|San Luis Potosí|Sinaloa|Sonora|Tabasco|Tamaulipas|Tlaxcala|Veracruz|Yucatán|Zacatecas'.split('|')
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
  let activo=true,ocupado=false,stock=null,conectado=false,autorizado=false,fallo=false
  const vigente=()=>activo&&auth.currentUser?.uid===user.uid
  const datos=new Map(),panel=crear('dialog'),lista=crear('div'),aviso=crear('p')
  const inicio=boton('Piezas solicitadas',()=>{if(vigente()){panel.showModal();actualizar()}})
  inicio.style.cssText+=';position:fixed;bottom:15px;left:12px;z-index:99;box-shadow:0 2px 8px #0003'
  panel.style.cssText='width:min(620px,94vw);max-height:85vh;overflow:auto;padding:18px;border-radius:14px;border:1px solid #ccc;color:#163e42;background:white;font:16px/1.45 system-ui;overflow-wrap:anywhere;margin:auto'
  panel.append(boton('Cerrar',()=>panel.close()),boton('Actualizar',()=>actualizar()),crear('h2','Piezas solicitadas'),aviso,lista)
  panel.onclose=()=>lista.replaceChildren()
  const ref=firebase.database().ref('catalogo_disponible')
  const cambio=s=>{stock=s.val()?.piezas||null;pintar()}
  const sinStock=()=>{stock=null;pintar()}
  async function api(accion,extra={}){
   const token=await user.getIdToken()
   if(!vigente())throw Error()
   const r=await fetch('https://gleaming-dolphin-832596.netlify.app/.netlify/functions/solicitudes',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({accion,...extra}),redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
   if(r.status===403){limpiar();throw Error()}
   if(!r.ok)throw Error()
   const obj=await r.json()
   if(!vigente())throw Error()
   return obj
  }
  function pintar(){
   if(!vigente()||!autorizado)return
   const items=Object.entries(stock||{}).map(([id,x])=>({...x,_id:id}))
   const filas=[...datos.values()].filter(x=>x.situacion==='pendiente').sort((a,b)=>b.fecha.localeCompare(a.fecha))
   const resultados=filas.map(x=>candidatos(x.pieza,items))
   const con= resultados.filter(m=>m.length).length
   inicio.textContent='Piezas solicitadas · '+filas.length+(con?' · '+con+' con coincidencias':'')+(fallo||!stock?' ⚠':'')
   if(!panel.open)return
   aviso.textContent=fallo?'No se pudo actualizar. Última lectura disponible.':!stock?'Sin lectura de existencias.':filas.length?'Revisa compatibilidad antes de contactar.':'Sin solicitudes pendientes.'
   lista.replaceChildren()
   filas.forEach((x,i)=>{
    const caja=crear('article')
    caja.style.cssText='padding:14px 0;border-top:1px solid #dedede'
    caja.append(crear('strong',x.pieza),crear('p',estados[x.estado-1]+' · '+new Date(x.fecha).toLocaleString('es-MX',{timeZone:'America/Monterrey'})+' · '+x.folio))
    const candidatosVisibles=resultados[i]
    if(stock)caja.append(crear('strong',candidatosVisibles.length?'Posibles coincidencias ('+candidatosVisibles.length+')':'Sin coincidencias por ahora'))
    for(const m of candidatosVisibles.slice(0,8)){
     const link=crear('a',m.titulo||m.modelo||m.familia)
     link.style.display='block';link.href='/catalogo.html?pieza='+encodeURIComponent(m._id)+'#'+encodeURIComponent(m.familia)
     link.target='_blank';link.rel='noopener noreferrer';caja.append(link)
    }
    const contacto=crear('div')
    caja.append(boton('Ver WhatsApp y foto',async()=>{
     try{
      const d=await api('contacto',{clave:x.clave})
      if(!caja.isConnected||!panel.open)return
      contacto.replaceChildren(crear('p',d.whatsapp))
      if(d.foto){const img=crear('img');img.src='data:image/jpeg;base64,'+d.foto;img.alt='Foto de la solicitud';img.style.maxWidth='100%';contacto.append(img)}
      contacto.append(boton('Preparar respuesta',()=>{
       if(vigente()&&confirm('¿Abrir WhatsApp para revisar la respuesta antes de enviarla?'))window.open('https://wa.me/52'+d.whatsapp+'?text='+encodeURIComponent('Hola, somos Tractopartes Magaña. Te contactamos por tu solicitud de '+x.pieza+'.'),'_blank','noopener,noreferrer')
      }))
     }catch{contacto.textContent='No se pudo consultar el contacto.'}
    }),boton('Marcar atendida',async()=>{
     if(!confirm('¿Quitar esta solicitud de pendientes? El registro se conserva.'))return
     try{await api('cerrar',{clave:x.clave});x.situacion='cerrada';pintar()}catch{aviso.textContent='No se pudo confirmar el cambio.'}
    }),contacto)
    lista.append(caja)
   })
  }
  async function actualizar(){
   if(!vigente()||ocupado||document.hidden)return
   ocupado=true
   try{
    let mas
    for(let i=0;i<5;i++){
     const r=await api('lista',{conocidas:[...datos.values()].map(x=>x.etag)})
     const vigentes=new Set(r.vigentes)
     for(const k of datos.keys())if(!vigentes.has(k))datos.delete(k)
     for(const f of r.fichas)datos.set(f.clave,f)
     mas=r.mas
     if(!mas)break
    }
    fallo=!!mas
    if(!autorizado){autorizado=true;document.body.append(inicio,panel);ref.on('value',cambio,sinStock);conectado=true}
   }catch{fallo=true}
   finally{ocupado=false;pintar()}
  }
  const timer=setInterval(actualizar,180000)
  document.addEventListener('visibilitychange',actualizar)
  window.addEventListener('online',actualizar)
  function limpiar(){
   activo=false;clearInterval(timer);datos.clear();inicio.remove();panel.remove()
   if(conectado)ref.off('value',cambio)
   document.removeEventListener('visibilitychange',actualizar)
   window.removeEventListener('online',actualizar)
  }
  detener=limpiar;actualizar()
 })
})()
