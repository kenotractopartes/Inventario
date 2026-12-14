;(()=>{
 if(window.solicitudesTma)return
 window.solicitudesTma=true
 const origin='https://fotonas.tractopartes.com'
 const esPatio=location.origin===origin
 const crear=(tag,texto)=>{const n=document.createElement(tag);n.textContent=texto;return n}
 function colocar(){
  if(document.getElementById('tma-solicitar'))return
  const ruta=location.pathname
  const aviso=ruta.startsWith('/privacy-policy')
  const ficha=esPatio&&ruta.startsWith('/piezas/')
  const catalogo=esPatio&&ruta==='/catalogo.html'
  if(esPatio&&!ficha&&!catalogo)return
  if(catalogo&&parent!==window)return
  const input=document.querySelector(ficha?'form[role=search] input':catalogo?'#buscar-pieza':'.tma-controles input[type=search],input[type=search],input[placeholder*="Buscar"]')
  const destino=aviso?document.body:ficha?document.querySelector('main'):catalogo?document.querySelector('#app'):input?.closest('.tma-controles,form')||document.querySelector('.c-product-details,footer')
  if(!destino)return
  const area=crear('section','')
  area.id='tma-solicitar'
  area.style.cssText='margin:12px auto;padding:12px 16px;box-sizing:border-box;background:white;color:#28194a;max-width:1050px;width:100%;font:16px/1.5 system-ui;border:1px solid #ded8ea;border-radius:10px;clear:both'
  if(aviso){
   area.append(crear('h2','Solicitudes de piezas · 14 de diciembre de 2026'),crear('p','Para buscar la pieza y responderte por WhatsApp guardamos tu descripción, teléfono, estado de entrega y foto opcional en Netlify. Solo Eugenio y Raúl tienen acceso interno. El consentimiento no incluye promociones. Aplican los plazos y derechos del aviso general.'))
   const a=crear('a','Consultar el aviso específico de solicitudes')
   a.href=origin+'/web/privacidad-piezas.html'
   area.append(a);destino.prepend(area);return
  }
  const boton=crear('button','¿No encontraste tu pieza?')
  boton.type='button';boton.style.cssText='font:700 17px system-ui;background:none;color:#381773;cursor:pointer;border:0;padding:6px'
  boton.setAttribute('aria-expanded','false')
  area.append(boton,crear('span',' Solicítala aquí los 365 días del año.'))
  let frame
  boton.onclick=()=>{
   if(!frame){
    frame=document.createElement('iframe')
    frame.title='Solicitud privada de pieza'
    frame.style.cssText='width:100%;border:0;height:780px'
    frame.referrerPolicy='no-referrer'
    frame.onload=()=>frame.contentWindow.postMessage({piezaTma:input?.value||document.querySelector('main h1,.hl-product-detail-product-name')?.textContent||''},origin)
    frame.src=origin+'/web/solicitar.html'
    area.append(frame)
   }else frame.hidden=!frame.hidden
   boton.setAttribute('aria-expanded',String(!frame.hidden))
  }
  if(ficha)destino.prepend(area)
  else if(catalogo||destino.matches('footer'))destino.before(area)
  else destino.after(area)
  if(ficha){
   const resultados=document.querySelector('#results')
   input?.addEventListener('input',()=>{
    if(resultados&&!resultados.hidden&&!resultados.querySelector('a')){
     const solicitar=crear('button','Solicitar esta pieza')
     solicitar.type='button';solicitar.onclick=()=>{resultados.hidden=true;if(!frame||frame.hidden)boton.click();area.scrollIntoView()}
     resultados.append(solicitar)
    }
   })
  }
 }
 colocar()
 if(!esPatio){
  let ruta=location.pathname
  new MutationObserver(()=>{
   if(ruta!==location.pathname){document.getElementById('tma-solicitar')?.remove();ruta=location.pathname}
   colocar()
  }).observe(document.body,{subtree:true,childList:true})
 }
})()
