;(()=>{
 if(window.tmaFolios)return;window.tmaFolios=true
const requireValue=(flag)=>{if(!flag)throw Error('Solicitud inválida')}
function mensaje(original,folio){
 requireValue(/^(WEB|CAT|INV|FB|IG)(-\d+)?$/.test(folio))
 return original.replace(/\n+\s*(?:Origen: [^\n]*|\((?:WEB|CAT|INV|FB|IG)(?:-\d+)?\))\s*$/i,'').trimEnd()+'\n\n('+folio+')'
}

// Se invoca exclusivamente al tocar un enlace de WhatsApp ya construido por ventas.
function gestor(pedir,abrir,{espera=950,reloj=Date.now,uuid=()=>crypto.randomUUID()}={}){
 const actuales=new Map()
 return function iniciar(evento,enlace,meta){
  if(!evento.isTrusted||evento.defaultPrevented||evento.button!==0||evento.metaKey||evento.ctrlKey||evento.shiftKey||evento.altKey)return
  if(!['WEB','FB','IG','INV','CAT'].includes(meta.canal))return
  const url=new URL(enlace.href)
  if(url.origin!=='https://wa.me'||!/^\/52\d{10}$/.test(url.pathname)||url.username||url.password)return
  const original=url.searchParams.get('text')
  if(!original)return
  const clave=JSON.stringify([url.href,meta.canal,meta.referencia])
  const anterior=actuales.get(clave)
  if(anterior&&(anterior.pendiente||reloj()-anterior.t<1800)){evento.preventDefault();return anterior.tarea}
  const id=anterior?.fallo&&reloj()-anterior.t<60000?anterior.id:uuid()
  evento.preventDefault()
  const estado={id,t:reloj(),pendiente:true,fallo:false}
  let ventana
  if(enlace.target==='_blank'){
   try{ventana=window.open('about:blank','_blank');if(ventana)ventana.opener=null}catch{}
  }
  actuales.set(clave,estado)
  estado.tarea=(async()=>{
   let cod=meta.canal
   const c=new AbortController()
   let timer
   try{
    const r=await Promise.race([Promise.resolve().then(()=>pedir({...meta,id},c.signal)),new Promise((_,fail)=>{timer=setTimeout(()=>{c.abort();fail(Error('Tiempo'))},espera)})])
    if(!new RegExp('^'+meta.canal+'-[1-9][0-9]{0,14}$').test(r))throw Error('Respuesta')
    cod=r
   }catch{estado.fallo=true}
   finally{clearTimeout(timer);estado.pendiente=false;estado.t=reloj()}
   url.searchParams.set('text',mensaje(original,cod))
   abrir(url.href,ventana)
  })()
  return estado.tarea
 }
}

 const destino='https://gleaming-dolphin-832596.netlify.app/.netlify/functions/folios'
 const patio='https://fotonas.tractopartes.com'
 function identificar(a){
   const ruta=location.pathname
   const nombre=a.dataset.cotizacionNombre
   if(location.origin===patio){
     if(ruta.startsWith('/piezas/')&&nombre){
       const ads=a.dataset.origenAds
       return ['CAT',nombre,/^G-(isx|9400|dd15|cascadia|eaton)(-[1-9]\d{0,17})?$/.test(ads)?ads+':'+ruta.split('/').filter(Boolean).pop():ruta]
     }
     if(ruta==='/catalogo.html'&&nombre&&a.dataset.cotizacionClave)return ['INV',nombre,a.dataset.cotizacionClave.replace('|',':')]
     if(/^\/wa\/(index\.html)?$/.test(ruta)&&/^liga[12]$/.test(a.id)){
       const q=new URLSearchParams(location.search)
       const red=(q.get('r')||'').toLowerCase()
       const canal=/^(facebook|fb)$/.test(red)?'FB':/^(instagram|ig)$/.test(red)?'IG':null
       if(!canal)return
       const ref=[q.get('ref'),q.get('v'),q.get('o')].find(x=>x&&/^[\w.:-]{1,120}$/.test(x))
       return [canal,window.__wa?.pieza||'Publicación',ref||'publicacion']
     }
   }else if(/^https:\/\/(www\.)?tractopartes\.com$/.test(location.origin)){
     if(a.matches('[data-tma-cotizar]')&&ruta.startsWith('/detalle-producto/product/')){
       return ['WEB',a.closest('.c-product-details')?.querySelector('.hl-product-detail-product-name')?.textContent,ruta.split('/')[3]]
     }
     if(a.matches('.tma-cotizar')){
       const msg=new URL(a.href).searchParams.get('text')||''
       const link=msg.split('\n').find(s=>s.startsWith(patio+'/catalogo.html?pieza='))
       if(link){
         const u=new URL(link)
         return ['INV',a.parentElement.querySelector('h3')?.textContent||msg.split('\n')[0],u.hash.slice(1)+':'+u.searchParams.get('pieza')]
       }
     }
   }
 }
 const iniciar=gestor(async (datos,signal)=>{
   const r=await fetch(destino,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(datos),signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
   if(!r.ok)throw Error()
   return (await r.json()).folio
 },(url,ventana)=>{
   if(ventana&&!ventana.closed){try{ventana.location.replace(url);return}catch{}}
   location.assign(url)
 })
 document.addEventListener('click',e=>{
   if(!e.isTrusted||!globalThis.crypto?.randomUUID||!globalThis.AbortController)return
   const a=e.target.closest?.('a[href]')
   if(!a||a.hostname!=='wa.me')return
   const meta=identificar(a)
   if(!meta)return
   const [canal,nombre,referencia]=meta
   if(!nombre||!referencia)return
   const producto=nombre.trim().replace(/[\u0000-\u001f]/g,' ').replace(/(?:\d[ -]?){10,}/g,'…').slice(0,160)
   iniciar(e,a,{canal,producto,referencia})
 })
})()

