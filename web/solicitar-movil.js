;(()=>{
 if(window.solicitudesTma)return
 window.solicitudesTma=true
 const origin='https://fotonas.tractopartes.com',patio=location.origin===origin
 const crear=(tag,texto='')=>{const n=document.createElement(tag);n.textContent=texto;return n}
 const area=crear('section'),boton=crear('button'),dialog=crear('dialog'),cerrar=crear('button','Cerrar ×')
 area.id='tma-solicitar'
 area.style.cssText='box-sizing:border-box;width:100%;max-width:1020px;margin:10px auto;padding:0 10px;clear:both'
 boton.type=cerrar.type='button'
 boton.style.cssText='box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:13px 15px;border-radius:12px;border:1px solid #ded6f0;background:#f6f3fc;color:#311569;cursor:pointer;text-align:left;font:700 16px/1.25 system-ui;white-space:normal'
 const titulo=crear('span','¿No encontraste tu pieza?'),nota=crear('small','Solicítala aquí · Disponible 24/7')
 nota.style.cssText='display:block;margin-top:4px;font:500 13px/1.3 system-ui;color:#554677'
 titulo.append(nota)
 const flecha=crear('span','→')
 flecha.style.cssText='border-radius:50%;color:white;background:#361675;padding:6px;flex:none;width:34px;height:34px;box-sizing:border-box;text-align:center;font:700 20px/20px system-ui'
 flecha.setAttribute('aria-hidden','true');boton.setAttribute('aria-haspopup','dialog')
 boton.append(titulo,flecha);area.append(boton)
 dialog.setAttribute('aria-label','Solicita tu pieza')
 dialog.style.cssText='position:fixed;inset:0;margin:auto;border:0;border-radius:18px;box-shadow:0 15px 80px #17112e50;padding:0;background:white;width:min(540px,96vw);max-width:96vw;height:min(770px,94vh);height:min(770px,94dvh);max-height:94vh;overflow:hidden'
 cerrar.style.cssText='display:block;margin:4px 10px 4px auto;padding:10px 14px;background:#f5f3fa;color:#321568;border:0;border-radius:12px;font:650 14px/20px system-ui;cursor:pointer'
 cerrar.onclick=()=>dialog.close()
 dialog.append(cerrar)
 let frame,input,ruta
 boton.onclick=()=>{
  if(!frame){
   frame=crear('iframe');frame.title='Solicitud privada de pieza'
   frame.style.cssText='display:block;width:100%;border:0;height:calc(100% - 48px)'
   frame.referrerPolicy='no-referrer'
   frame.onload=()=>frame.contentWindow.postMessage({piezaTma:input?.value||document.querySelector('.hl-product-detail-product-name')?.textContent||(patio&&ruta.startsWith('/piezas/')?document.querySelector('main h1')?.textContent:'')||''},origin)
   frame.src=origin+'/web/solicitar.html?v=1512b'
   dialog.append(frame)
  }
  dialog.showModal()
 }
 function colocar(){
  if(ruta!==location.pathname){
   ruta=location.pathname;area.remove();dialog.close();frame?.remove();frame=null;input=null
   area.replaceChildren(boton)
  }
  if(ruta.startsWith('/privacy-policy')){
   if(area.isConnected)return
   const a=crear('a','Ver aviso de solicitudes');a.href=origin+'/web/privacidad-piezas.html'
   area.replaceChildren(crear('h2','Solicitudes de piezas'),crear('p','Para buscar tu pieza y responderte por WhatsApp guardamos tu descripción, teléfono y foto opcional en Netlify. Solo Eugenio y Raúl tienen acceso interno. No incluye promociones.'),a)
   document.body.prepend(area);return
  }
  const ficha=patio&&ruta.startsWith('/piezas/'),catalogo=patio&&ruta==='/catalogo.html'
  if(patio&&!ficha&&!catalogo)return
  if(catalogo&&parent!==window)return
  if(!dialog.isConnected)document.body.append(dialog)
  const selector=ficha?'form[role=search] input':catalogo?'#buscar-pieza':'.tma-controles input[type=search],input[type=search],input[placeholder*="Buscar"]'
  const actual=[...document.querySelectorAll(selector)].find(n=>n.offsetWidth&&n.offsetHeight)
  if(dialog.open)return
  if(area.isConnected&&area.offsetWidth&&input===actual)return
  if(ficha&&actual&&actual!==input)actual.addEventListener('input',()=>{
   const resultados=document.querySelector('#results')
   if(resultados&&!resultados.hidden&&!resultados.querySelector('a,button')){
    const solicitar=crear('button','Solicitar esta pieza')
    solicitar.type='button';solicitar.onclick=()=>{resultados.hidden=true;boton.click()}
    resultados.append(solicitar)
   }
  })
  input=actual
  const destino=ficha?document.querySelector('main'):catalogo?document.querySelector('#app'):input?.closest('.tma-controles,.c-searchbar,form')||document.querySelector('.c-product-details,footer,.c-section')
  if(!destino)return
  if(ficha)destino.prepend(area)
  else if(catalogo||destino.matches('footer'))destino.before(area)
  else if(destino.nextElementSibling!==area)destino.after(area)
 }
 let pendiente=false
 function revisar(){if(!pendiente){pendiente=true;requestAnimationFrame(()=>{pendiente=false;colocar()})}}
 dialog.onclose=revisar
 window.addEventListener('resize',revisar)
 window.addEventListener('load',revisar)
 new MutationObserver(revisar).observe(document.body,{childList:true,subtree:true})
 colocar()
})()
