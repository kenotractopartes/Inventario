;(()=>{
 const auth=firebase.auth()
 let clean=()=>{}
 auth.onAuthStateChanged(user=>{
  clean()
  if(!user||!esCuentaIrvin(user))return
  const nav=document.querySelector('body>nav button[data-view="salidas"]')
  const base=document.getElementById('view-salidas')
  if(!nav||!base)return
  function el(tag,text=''){const n=document.createElement(tag);n.textContent=text;return n}
  const b=el('button','💬 Seguimientos'),panel=el('section'),list=el('div')
  b.type='button';b.dataset.view='seguimientos'
  panel.id='view-seguimientos';panel.className='view'
  panel.append(el('style',`
   #view-seguimientos .seg-card{border:1px solid #91a49c66;border-radius:14px;padding:18px;margin:12px 0;overflow-wrap:anywhere}
   #view-seguimientos summary{cursor:pointer;font-weight:700;line-height:1.6}
   #view-seguimientos p{line-height:1.5;margin:.6em 0}
   #view-seguimientos .seg-meta{font-size:14px;opacity:.82}
   #view-seguimientos details p{padding:10px;background:#69af9d18;border-radius:8px;white-space:pre-wrap}
  `),el('h2','Mis seguimientos'),el('p','Irvin · Clientes de tu línea de WhatsApp'),list)
  nav.after(b);base.after(panel)
  let active=true,ref=null,cb=null,epoch=0
  function stop(){
   epoch++
   if(ref)ref.off('value',cb)
   ref=null;list.replaceChildren()
  }
  function notice(title,body){
   const card=el('div');card.className='seg-card'
   card.append(el('strong',title),el('p',body));list.replaceChildren(card)
  }
  function load(){
   stop()
   const id=epoch
   const current=()=>active&&id===epoch&&auth.currentUser?.uid===user.uid&&panel.classList.contains('active')
   if(!current())return
   notice('Consultando seguimientos…','')
   ref=firebase.database().ref('seguimientos_vendedor/'+user.uid).limitToLast(100)
   cb=snap=>{
    if(!current())return
    list.replaceChildren()
    snap.forEach(child=>{
     const x=child.val()
     if(x?.vendedorUid!==user.uid||x.lineaVerificada!==true||!x.cliente)return
     const row=el('details');row.className='seg-card'
     const meta=el('div',[x.estado||'Pendiente',x.ultimoContacto].filter(Boolean).join(' · '));meta.className='seg-meta'
     row.append(el('summary',x.cliente+' · '+(x.pieza||'Pieza por confirmar')),meta)
     const msgs=Array.isArray(x.mensajes)?x.mensajes:[]
     for(const m of msgs)if(m?.texto)row.append(el('p',(m.entrante?'Cliente':'Irvin')+' · '+m.texto))
     if(!msgs.length)row.append(el('p','Sin mensajes disponibles.'))
     list.append(row)
    })
    if(!list.childElementCount)notice('Aún no hay seguimientos','La conexión con WhatsApp está pendiente. Aquí aparecerán tus clientes cuando se valide tu línea.')
   }
   ref.on('value',cb,()=>{if(current())notice('No pudimos cargar tus seguimientos','Vuelve a entrar a este apartado para reintentar.')})
  }
  b.onclick=()=>{if(active&&auth.currentUser?.uid===user.uid){showView('seguimientos');load()}}
  const observer=new MutationObserver(()=>{if(!panel.classList.contains('active'))stop()})
  observer.observe(panel,{attributes:true,attributeFilter:['class']})
  clean=()=>{active=false;observer.disconnect();stop();if(panel.classList.contains('active'))showView('camiones');panel.remove();b.remove();clean=()=>{}}
 })
})()

