;(()=>{
'use strict'
function folioVisible(r){return /^PS-/i.test(r.folio||'')?'':r.folio||''}
function permitido(linea, persona){
 return linea==='Irvin' ? persona==='Irvin' :
 linea==='Compartida' && ['Eugenio','Daniel','Raúl','Ricardo'].includes(persona)
}
function evaluar(c, hoy){
 if(!c.lineaVerificada || !c.id || !c.sku || !['Irvin','Compartida'].includes(c.linea) || !c.cliente || !Number.isFinite(hoy))return null
 const eventos=c.eventos
 if(!eventos.length||eventos.some((e,i)=>!Number.isFinite(e.dia)||e.dia>hoy||(i&&eventos[i-1].dia>e.dia)))return null
 const pagos=(c.ventas||[]).filter(v=>v.id&&v.pedido===c.id&&v.cliente===c.cliente&&v.linea===c.linea&&v.sku===c.sku)
 if(pagos.length===1&&pagos[0].conciliada===true&&pagos[0].totalCubierto===true&&pagos[0].vigente===true)
  return {tipo:'venta',motivo:'Pago conciliado · '+pagos[0].id}
 if(pagos.length||c.cerrado||c.incompleto||eventos.some(e=>['rechazo','baja','llamadaResuelta','cancelacion','pagoReportado','comprobante','anticipo','otraPieza'].includes(e.tipo)))return null
 let cliente=false, vendedor=false, coincide=false, precio=false, avance='', promesas=new Map(), desde=null,fecha=null
 for(const e of eventos){
  if(e.tipo==='retomar'){
   if(!Number.isFinite(e.fecha))return null
   fecha=e.fecha
  }
  if(e.de==='cliente'){
   cliente=true;desde=null
   if(e.tipo!=='retomar')fecha=null
   if(e.tipo==='confirmaPieza'&&vendedor)coincide=true
   if(e.tipo==='retomar'&&coincide&&precio)desde=e.dia
   if(coincide&&['envio','constancia','pedido'].includes(e.tipo))avance={envio:'Envió datos de envío',constancia:'Envió constancia fiscal',pedido:'Pidió los datos de pago'}[e.tipo]
   continue
  }
  if(e.de!=='tienda')return null
  vendedor=true
  if(e.tipo==='promesa'){if(!e.tarea||!Number.isFinite(e.fecha))return null;promesas.set(e.tarea,e.fecha)}
  if(e.tipo==='cumple'){promesas.delete(e.tarea);desde=null}
  if(e.tipo==='precio'&&cliente&&e.importe>0)precio=true
  if(e.tipo==='cuenta'&&coincide)avance='Se enviaron datos de pago'
  if(coincide&&precio&&['precio','cuenta','confirmaEnvio','cierreOferta'].includes(e.tipo))desde=e.dia
  if(e.tipo==='seguimiento')return null
 }
 if(!cliente||!vendedor||fecha!=null&&hoy<fecha)return null
 for(const [tarea,vence] of promesas)if(hoy>=vence)return {tipo:'equipo',motivo:tarea}
 if(promesas.size||!coincide||!precio||desde===null||(fecha===null&&hoy<desde+(avance?1:2)))return null
 return {tipo:'cliente',motivo:fecha!==null?'Retomar en la fecha acordada':avance||'Confirmó la pieza y recibió precio',prioridad:!!avance}
}
// Entradas del catálogo disponible v2. Una primera carga establece la base.
function validar(s){
 if(!s||s.version!==2||!Number.isSafeInteger(s.revision)||s.revision<=0||
 !Number.isSafeInteger(s.total)||s.total<0||Array.isArray(s.piezas)||typeof(s.piezas??{})!=='object'||
 Object.keys(s.piezas||{}).length!==s.total||Object.values(s.piezas||{}).some(p=>!p?.familia||!p.titulo))
 throw Error('Catálogo incompleto')
}
function actualizar(prev,s){
 validar(s)
 if(prev&&s.revision<=prev.revision)return prev
 const altas=Object.create(null)
 for(const id of Object.keys(s.piezas||{})){
  altas[id]=prev?(prev.altas[id]??s.revision):0
 }
 return {revision:s.revision,altas}
}
function recuperados(hist,s,estado,persona){
 validar(s)
 if(estado.revision!==s.revision)throw Error('Revisión distinta')
 const norm=x=>typeof x==='string'?x.trim().replace(/\s+/g,' ').toLowerCase():''
 const salida=new Map()
 const autorizar=typeof module==='undefined'?permitido:require('./motor.js').permitido
 const pendientes=new Map()
 for(const h of hist){
  if(!h?.id||!autorizar(h.linea,persona))continue
  pendientes.set(JSON.stringify([h.linea,h.id]),h)
 }
 // El último estado de una solicitud sustituye sus versiones previas.
 for(const h of pendientes.values()){
  if(h.lineaVerificada!==true||!h.id||!h.cliente||!h.folio||
    h.estado!=='sinStock'||h.vigente!==true||h.baja||h.incompleto||h.cerrado||h.venta||h.avisado||
    !Number.isSafeInteger(h.fecha)||h.fecha<=0||!h.eventos?.length)continue
  const f=h.ficha
  if(!f||!norm(f.familia)||!norm(f.marca)||!norm(f.titulo)||!['motor','paso','terminacion'].some(k=>norm(f[k])))continue
  const campos=Object.keys(f)
  if(campos.some(k=>!['familia','marca','titulo','motor','paso','terminacion'].includes(k)||!norm(f[k])))continue
  const matches=Object.entries(s.piezas||{}).filter(([id,p])=>estado.altas[id]>h.fecha&&campos.every(k=>norm(f[k])===norm(p[k])))
  if(!matches.length)continue
  matches.sort(([a],[b])=>estado.altas[b]-estado.altas[a])
  const id=matches[0][0],alta=estado.altas[id]
  const key=JSON.stringify([h.linea,h.cliente,campos.sort().map(k=>[k,norm(f[k])])])
  if(salida.has(key)&&salida.get(key).fecha>=h.fecha)continue
  salida.set(key,{...h,tipo:'llegada',alta,unidad:id,motivo:'Disponible en patio',pieza:f.titulo.replace(':',''),vendedor:h.linea==='Irvin'?'Irvin':'Raúl y Daniel'})
 }
 return [...salida.values()].sort((a,b)=>b.alta-a.alta)
}
function enriquecer(s){
 validar(s)
 if(s.detalles&&s.detalles.revision!==s.revision)throw Error('Ficha desactualizada')
 const piezas=Object.create(null)
 for(const [id,p] of Object.entries(s.piezas||{})){
  const d=s.detalles?.porPieza?.[id]||{},fila={...p,modelo:d.modelo||p.modelo,anio:d.anio||p.anio}
  for(const k of ['marca','motor','paso','terminacion']){
   const valor=String(d[k]||'').trim()
   if(!fila[k])fila[k]=valor
   else if(valor&&valor.toLowerCase()!==String(fila[k]).trim().toLowerCase())fila[k]=''
  }
  piezas[id]=fila
 }
 return {version:2,piezas,total:s.total,revision:s.revision}
}
async function leerCatalogo(){
 const r=await fetch('https://inventario-julio-26-default-rtdb.firebaseio.com/catalogo_disponible.json',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('Catálogo no disponible')
 return enriquecer(await r.json())
}
function apta(p){return Boolean(p.marca&&(p.motor||p.terminacion||p.paso))}
function diaMX(t){
 if(!Number.isSafeInteger(t)||!Number.isFinite(new Date(t).getTime()))return ''
 return new Date(t).toLocaleDateString('sv-SE',{timeZone:'America/Monterrey'})
}
function edadMX(t,hoy){
 if(!diaMX(t)||!diaMX(hoy)||t>hoy)return 'Fecha por confirmar'
 const d=(Date.parse(diaMX(hoy))-Date.parse(diaMX(t)))/86400000
 return d===0?'Hoy':d===1?'Ayer':'Hace '+d+' días'
}
function proteger(t){
 const s=String(t||'').replace(/\s+/g,' ').trim()
 if(/@|https?:|clabe|domicilio|rfc\b|calle |tarjeta|(?:\d[\s.-]*){9}|cuenta\s*(?:es|n[oú]|:)/i.test(s))return '[Datos omitidos]'
 return s.slice(0,200)
}
function precioMensaje(e){
 if(e.de!=='tienda'||e.moneda&&e.moneda!=='MXN')return null
 const s=proteger(e.texto)
 if(/(?:usd|d[oó]lares|anticipo|abono|dep[oó]sito de|por confirmar|aprox|desde |no cuesta|sin precio|presupuesto|antes |cancel|cotizaci[oó]n vencida|[?])/i.test(s))return null
 const m=[...s.matchAll(/(?:\$\s*|\b(?:total|cuesta|queda en|precio|son)\s*:?\s*)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![\d.,]\d|\d)/gi)]
 if(m.length!==1||/\d\s*(?:o|a|más|\+)\s*\$?\d/i.test(s)||/\d\s*(?:a|o)\s*\d/.test(s))return null
 const n=Number(m[0][1].replaceAll(',','')+'.'+(m[0][2]||'0'))
 if(!n||n>9999999||e.importe!=null&&e.importe!==n)return null
 return n
}
function sintetizar(r,hoy=Date.now()){
 const ev=r.eventos||[],ultimo=ev.at(-1),indicadores=r.evidencia||[]
 const sugerido=ev[indicadores[0]-1]
 const pedido=sugerido?.de==='cliente'&&['pregunta','confirmaPieza'].includes(sugerido.tipo)&&!/\b(?:pago|comprobante|cuenta|factura)\b/i.test(sugerido.texto)?sugerido:ev.find(e=>e.de==='cliente'&&e.tipo==='pregunta')||ev.find(e=>e.de==='cliente')
 const oferta=ev.findLast(e=>e.de==='tienda'&&(e.tipo==='precio'||e.tipo==='retiroPrecio'))
 const monto=oferta&&oferta.tipo==='precio'&&oferta.importe>0?precioMensaje(oferta):null
 const dinero=monto?new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',minimumFractionDigits:Number.isInteger(monto)?0:2}).format(monto)+' MXN':oferta?'Revisar cotización':'Sin cotización registrada'
 const promesa=ev.findLast(e=>e.de==='tienda'&&e.tipo==='promesa'&&e.tarea===r.motivo)
 const avance=ev.findLast(e=>['cuenta','envio','constancia','retomar','pedido'].includes(e.tipo))
 const evidencia=ev[indicadores[2]-1]
 const prueba=promesa||avance||(evidencia?.tipo==='confirmaPieza'?evidencia:ev.findLast(e=>e.de==='cliente'&&e.tipo==='confirmaPieza'))
 const pago=ev.some(e=>['comprobante','anticipo','pagoReportado'].includes(e.tipo))
 let acuerdo,accion
 if(r.tipo==='venta'){
  acuerdo='Pago completo conciliado con el pedido.';accion='Venta cerrada. No insistir.'
 }else if(pago){
  acuerdo='Hay un indicio de pago sin conciliar.';accion='Comprobar el pago antes de contactar.'
 }else if(r.tipo==='llegada'){
  acuerdo=r.resumen||'No había existencia al consultar.';accion='Comparar la pieza '+r.unidad+' con lo solicitado y verificar disponibilidad antes de avisar.'
 }else if(r.tipo==='solicitada'){
  acuerdo=r.resumen;accion='Si encontraste una pieza, confirma modelo y compatibilidad con el cliente antes de ofrecerla.'
 }else if(r.tipo==='equipo'){
  acuerdo='Quedó pendiente de la tienda. '+r.motivo+'.';accion=r.motivo+' y comprobar si ya se resolvió por teléfono.'
 }else{
  acuerdo=({cuenta:'Se enviaron los datos de pago. Falta confirmar si seguirá con la compra.',envio:'El cliente compartió datos de envío. Falta su confirmación.',constancia:'El cliente compartió información fiscal.',retomar:'Se acordó retomar la conversación.',pedido:'Pidió los datos para pagar.'})[avance?.tipo]||'El cliente identificó la pieza y recibió la cotización.'
  accion=!monto?'Revisar el precio antes de retomar.':avance?.tipo==='cuenta'?'Preguntar si pudo realizar el pago o si necesita ayuda.':'Confirmar si aún le interesa la pieza y si falta aclarar algo.'
 }
 const matiz=ev.findLast(e=>e.de==='cliente'&&e.tipo==='confirmaPieza'&&!/^(sí,? )?es[ae]? (la )?pieza\.?$/i.test(e.texto))
 const detalle=matiz&&matiz.texto?.length>20?proteger(matiz.texto):r.ficha?[r.ficha.marca,(r.ficha.motor||r.ficha.paso||r.ficha.terminacion||''),r.ficha.paso,r.ficha.terminacion].filter(Boolean).join(' · '):r.tipo==='equipo'?'Consulta técnica':pedido&&proteger(pedido.texto)!=='Busco '+r.pieza+'.'?proteger(pedido.texto):'Pieza identificada'
 const incluye=monto?(/\b(sin (?:flete|envío)|más (?:flete|envío)|(?:flete|envío) aparte)\b/i.test(oferta.texto)?'Flete aparte':/\b(con (?:flete|envío)|(?:envío|flete) incluido)\b/i.test(oferta.texto)?'Incluye flete':''):''
 if(promesa&&proteger(promesa.texto)!=='[Datos omitidos]')acuerdo+=' “'+proteger(promesa.texto)+'”'
 if(ultimo?.de==='cliente'&&r.tipo==='cliente'&&ultimo.tipo!=='retomar')accion='Revisar la última respuesta antes de contactar.'
 const citas=[...new Set([pedido,matiz,oferta,prueba,ultimo])].filter(e=>e&&e.texto&&!['cuenta','envio','constancia','comprobante','pagoReportado'].includes(e.tipo)).sort((a,b)=>ev.indexOf(a)-ev.indexOf(b)).map(e=>({de:e.de==='cliente'?'Cliente':'Ventas',texto:proteger(e.texto)}))
 return {pieza:r.pieza,detalle,incluye,autor:ultimo?.de==='cliente'?'Cliente':r.vendedor,dinero,acuerdo,accion,citas,fecha:oferta?.ts||r.fecha,edad:edadMX(oferta?.ts||r.fecha,hoy),ultimo:edadMX(ultimo?.ts,hoy),cotizada:!!oferta?.ts}
}
function recuperada(r){
 if(!Array.isArray(r.eventos)||r.tipo!=='venta'||!r.ventaId||!Number.isSafeInteger(r.pagadaEn))return false
 const t=r.eventos.find(e=>e.tipo==='seguimiento'&&e.de==='tienda'&&e.origen==='mesa'&&e.entregado===true&&e.ts>r.oportunidadEn)
 return !!t&&r.eventos.some(e=>e.de==='cliente'&&e.ts>t.ts&&e.ts<r.pagadaEn&&!['rechazo','baja','comprobante','anticipo'].includes(e.tipo)&&e.tipo==='reanuda')
}
// Instanciar una vez por sesión. El servidor asigna línea y expedientes.
async function conectarMesa(auth,db,pintar,fallo,supervision){
 const uid=auth.currentUser?.uid
 if(!uid)throw Error('Sesión necesaria')
 const raiz=db.ref('mesa_v1')
 const linea=supervision||(await raiz.child('accesos').child(uid).once('value')).val()
 if(!['Irvin','Compartida'].includes(linea)||auth.currentUser?.uid!==uid)throw Error('Sin línea')
 const casos=raiz.child('casos').child(linea),arch=raiz.child('archivo').child(linea)
 let registros,marcas,conectado=false,fin=false
 const turnos=raiz.child('turnos').child(linea),sesion=Array.from(crypto.getRandomValues(new Uint8Array(18)),x=>x.toString(16).padStart(2,'0')).join('')
 let apartados,offset=0
 const apagar=[]
 function cerrar(){if(fin)return;fin=true;apagar.forEach(f=>f());pintar(null)}
 const vigente=()=>!fin&&auth.currentUser?.uid===uid
 function mostrar(){
  if(!vigente())return cerrar()
  if(!conectado||!registros||!marcas||!apartados)return pintar(null)
  const lista=Object.entries(registros).filter(([id,r])=>r.lineaVerificada===true&&r.linea===linea)
  pintar({linea,casos:lista.map(([id,r])=>({...r,id,ocupadoHasta:apartados[r.contactoId]?.sesion!==sesion?(apartados[r.contactoId]?.inicio||0)+600000-offset:0,version:marcas[id]?.version||0,estadoArchivo:marcas[id]?.estado||'activo'}))})
 }
 function escuchar(ref,set){
  const fn=s=>{set(s.val());mostrar()}
  apagar.push(()=>ref.off('value',fn))
  ref.on('value',fn,()=>{if(!fin){cerrar();fallo('Acceso interrumpido')}})
 }
 apagar.push(auth.onAuthStateChanged(u=>{if(u?.uid!==uid)cerrar()}))
 escuchar(db.ref('.info/connected'),v=>{conectado=v===true})
 escuchar(db.ref('.info/serverTimeOffset'),v=>{offset=Number(v)||0})
 escuchar(turnos,v=>{apartados=v||{}})
 escuchar(casos,v=>{registros=v||{}})
 escuchar(arch,v=>{marcas=v||{}})
 async function guardar(id,estado,version){
  if(!vigente()||!conectado||!marcas||!Object.hasOwn(registros||{},id)||registros[id]?.linea!==linea||
    !registros[id].lineaVerificada||!['activo','archivar','llamada','atendido'].includes(estado))throw Error('No disponible')
  if((marcas[id]?.version||0)!==version)throw Error('Otro equipo actualizó este registro')
  const result=await arch.child(id).transaction(anterior=>{
    if(!vigente()||!conectado||(anterior?.version||0)!==version)return
    return {estado,autor:uid,version:version+1,fecha:{'.sv':'timestamp'}}
  },undefined,false)
  if(!result.committed)throw Error('Otro equipo actualizó este registro')
 }
 async function tomar(id){
  const r=registros?.[id],k=r?.contactoId
  if(!vigente()||!conectado||!r?.lineaVerificada||r.linea!==linea||!k||!/^[a-zA-Z0-9_-]{1,90}$/.test(k)||r.baja||r.cerrado||r.tipo==='venta'||(marcas[id]&&marcas[id].estado!=='activo'))throw Error('No disponible')
  const t=await turnos.child(k).transaction(v=>{
   if(!vigente()||!conectado||v&&v.inicio+600000>Date.now()+offset&&v.sesion!==sesion)return
   return {id,sesion,autor:uid,inicio:{'.sv':'timestamp'}}
  },undefined,false)
  if(!t.committed||!vigente()||!conectado||registros[id]?.contactoId!==k||registros[id].baja||registros[id].cerrado||marcas[id]&&marcas[id].estado!=='activo')throw Error('Contacto en atención')
 }
 return {cerrar,guardar,tomar,linea}
}

const secciones={pendientes:'Pendientes',cliente:'Retomar compra',solicitada:'Piezas solicitadas',llegada:'Ya llegó',venta:'Ventas confirmadas'}
const seccion=r=>r.tipo==='equipo'?'pendientes':r.tipo
// Texto local. Usar la pieza y la gestión, nunca pegar mensajes privados en el borrador.
function sugerencia(r){
 const pieza=proteger(r.pieza).replace(/[¡!¿?]/g,'').replace(/ · /g,' ').trim()
 const valida=pieza&&pieza!=='[Datos omitidos]'&&pieza.length<=110
 const asunto=valida?pieza[0].toLowerCase()+pieza.slice(1):'pieza'
 const femenina=/^(?:pieza|cabeza|puerta|cabina|mancuerna|transmisión|caja|computadora|quinta|funda|campana)\b/i.test(asunto)
 const art=femenina?'la':'el',pron=femenina?'la':'lo',obj=art+' '+asunto
 const eventos=r.eventos||[]
 if(r.tipo==='venta')return 'Qué tal, ¿cómo te fue con '+obj+', todo bien?'
 if(eventos.some(e=>['comprobante','anticipo','pagoReportado'].includes(e.tipo)))return 'Buen día, te escribo por '+obj+', déjame revisar cómo va tu pedido y te aviso'
 if(r.tipo==='llegada')return 'Qué tal, me habías preguntado por '+obj+', nos llegó '+(femenina?'una':'uno')+' que podría servirte, ¿te paso fotos para comparar?'
 if(r.tipo==='solicitada'){
  if(/^(?:puerta|cofre)\b/i.test(asunto)&&!r.modelo)return 'Qué tal, me habías preguntado por '+obj+', ¿me recuerdas el modelo y año del camión para revisarte bien?'
  if(!r.modelo&&!r.referencia)return 'Buen día, cuando me preguntaste por '+obj+' no '+pron+' teníamos, ¿para qué modelo '+pron+' buscas?'
  return 'Qué tal, la otra vez que me preguntaste por '+obj+' no '+pron+' teníamos, ¿todavía te hace falta o ya '+pron+' conseguiste?'
 }
 if(/foto|imagen|video/i.test(r.motivo))return 'Qué tal, te quedé a deber '+(/video/i.test(r.motivo)?'el video':'las fotos')+(femenina?' de la ':' del ')+asunto+', ¿qué parte te interesa ver más de cerca?'
 if(/env[ií]o|flete/i.test(r.motivo))return 'Buen día, estoy revisando lo del envío '+(femenina?'de la ':'del ')+asunto+', ¿me confirmas a qué ciudad sería?'
 if(r.tipo==='equipo')return 'Buen día, me quedó pendiente revisar contigo lo '+(femenina?'de la ':'del ')+asunto+', ¿todavía te puedo ayudar con eso?'
 const precio=eventos.findLast(e=>e.de==='tienda'&&['precio','retiroPrecio'].includes(e.tipo))
 const monto=precio&&precio.tipo==='precio'&&precioMensaje(precio)
 if(monto)return 'Qué tal, ¿cómo viste '+obj+' que te había cotizado en $'+monto.toLocaleString('es-MX')+', te quedó alguna duda?'
 return 'Qué tal, ¿cómo vas con lo '+(femenina?'de la ':'del ')+asunto+', todavía '+pron+' andas buscando?'
}
function vistaRespuesta(el,txt){
 const dialog=nodo('dialog'),campo=nodo('textarea'),estado=nodo('p'),cerrar=nodo('button','Cerrar')
 dialog.className='borrador'
 dialog.setAttribute('aria-label','Vista previa de respuesta')
 campo.readOnly=true
 campo.value=txt
 campo.setAttribute('aria-label','Respuesta inteligente')
 estado.setAttribute('role','status')
 cerrar.type='button'
 cerrar.onclick=()=>dialog.close()
 dialog.onclose=()=>dialog.remove()
 dialog.append(nodo('b','Vista previa'),campo,estado,cerrar)
 el.append(dialog)
 dialog.showModal()
 const manual=()=>{
  if(!dialog.isConnected)return
  estado.textContent='Selecciona y copia el texto con ⌘ C o Ctrl C'
  campo.focus();campo.select()
 }
 try{
  navigator.clipboard.writeText(txt).then(()=>{estado.textContent='Respuesta copiada, lista para pegar'},manual)
 }catch{manual()}
}
function tarjetas(raiz){
 const css=document.createElement('style')
 css.textContent=`
 .tma.mesa .borrador{background:var(--bg,#fff);color:var(--ink);width:min(440px,86vw);padding:20px;border:1px solid var(--line);border-radius:14px}
 .tma.mesa .borrador::backdrop{background:#061b2280}
 .tma.mesa .borrador textarea{display:block;box-sizing:border-box;width:100%;min-height:8em;margin-top:12px;border:1px solid var(--line);border-radius:8px;background:transparent;color:inherit;padding:12px;font:inherit;line-height:1.5}
 .tma.mesa .borrador p{font-size:14px}
 .tma.mesa .actions .link{white-space:normal;overflow-wrap:anywhere}
 .tma.mesa .tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));align-items:stretch;gap:10px;margin:18px 0}
 .tma.mesa .tabs button{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;min-height:82px;padding:14px;text-align:left;white-space:normal;line-height:1.2;font-size:clamp(16px,1.2vw,20px);font-weight:700;border-radius:13px}
 .tma.mesa .tabs span{overflow-wrap:anywhere}
 .tma.mesa .tabs b{font-size:26px;font-variant-numeric:tabular-nums;line-height:1.15;min-width:1.6em;text-align:center;border-radius:12px;padding:6px;background:color-mix(in srgb,currentColor 9%,transparent)}
 .tma.mesa .tabs .conDatos:not(.sel){border-color:#39856d;box-shadow:inset 0 -3px #39856d}
 .tma.mesa .tabs .conDatos b{background:#ffe1a1;color:#532f02}
 .tma.mesa .tabs .sel{background:#154e40;color:white;border-color:#154e40;box-shadow:inset 0 -4px #60c5a1}
 .tma.mesa .tabs button:is(:hover,:focus-visible){outline:2px solid #469a82;outline-offset:2px}
 .tma.mesa .otros summary{padding:12px;cursor:pointer;font-weight:600}
 @media(max-width:1150px){.tma.mesa .tabs button{flex-direction:column-reverse;align-items:flex-start;justify-content:flex-end;padding:10px}}
 @media(max-width:820px){.tma.mesa .tabs{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.tma.mesa .tabs button{flex-direction:row;align-items:center;justify-content:space-between;font-size:15px;min-height:66px;padding:9px}.tma.mesa .tabs b{font-size:21px}.tma.mesa .tabs button:last-child{grid-column:1/-1;min-height:50px}}
 `
 raiz.append(css)
}
// Empates en el orden habitual. Archivados conserva su botón independiente.
function ordenarSecciones(por){
 return Object.keys(secciones).sort((a,b)=>por(b).length-por(a).length)
}
function botonSeccion(btn,k,n,actual){
 const nombre=secciones[k]||'Archivados'
 const texto=k==='archivo'?nombre+' '+n:'<span>'+nombre+'</span> <b>'+n+'</b>'
 return btn('tipo',k,texto,(actual===k?'sel ':'')+(n&&k!=='venta'&&k!=='archivo'?'conDatos':''),nombre+' '+n)
}
// Cada conversación activa ocupa una sola sección. Conservar las gestiones independientes.
function distribuir(filas,archivo,clave,filtrar){
 const orden=['llegada','pendientes','cliente','solicitada','venta']
 const grupos=new Map(), resultado={archivo:[]}
 for(const k of orden)resultado[k]=[]
 for(const r of filas){
  if(!filtrar(r)||!orden.includes(seccion(r)))continue
  if(archivo.has(clave(r))){resultado.archivo.push(r);continue}
  const contacto=r.telefonoVerificado&&r.telefono?'tel:'+r.telefono:r.hilo?'hilo:'+r.hilo:r.contactoId?'contacto:'+r.contactoId:'id:'+clave(r)
  const id=JSON.stringify([r.linea,contacto])
  if(!grupos.has(id))grupos.set(id,[])
  grupos.get(id).push(r)
 }
 for(const registros of grupos.values()){
  registros.sort((a,b)=>orden.indexOf(seccion(a))-orden.indexOf(seccion(b))||b.fecha-a.fecha)
  const [principal,...otros]=registros
  resultado[seccion(principal)].push({...principal,otros})
 }
 return k=>resultado[k]||[]
}
function mostrarFila(r,fila,abierto,clave){
 const otros=r.otros||[]
 if(!otros.length)return fila(r)
 const abrir=otros.some(o=>[clave(o),'resumen:'+clave(o)].includes(abierto))
 return fila(r)+'<details class="otros"'+(abrir?' open':'')+'><summary>Otros asuntos de este chat ('+otros.length+')</summary>'+otros.map(fila).join('')+'</details>'
}
async function montarMesa(raiz,auth,db,signal,lector,contar,soloCuenta=false,supervision){
const control=new AbortController();raiz.innerHTML="<div id=\"tma-oportunidades\"><div class=\"tma mesa\" aria-label=\"Mesa de ventas\"></div></div>\n<style>\n.tma{color-scheme:light dark;--ink:light-dark(#153c36,#eaf6ef);--papel:light-dark(#fff,#1b302e);--bg:light-dark(#f6f6ef,#112321);--line:light-dark(#d9e1db,#425854);--sub:light-dark(#536962,#b2cac2);font:14px/1.4 -apple-system,BlinkMacSystemFont,Arial,sans-serif;color:var(--ink);background:var(--bg);border-radius:14px;overflow:hidden;container-type:inline-size;min-height:755px}\n.tma *{box-sizing:border-box;overflow-wrap:anywhere;min-width:0}\n.tma .brand,.tma .top,.tma .actions,.tma .tabs,.tma .notice{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}\n.tma .brand{background:light-dark(#123f39,#0b3731);color:#fff;padding:17px 4%;font-size:12px;font-weight:750;letter-spacing:1px}\n.tma .brand span{color:#ffe3a9;font-weight:500;letter-spacing:0}\n.tma .main{padding:22px 3%}\n.tma h2,.tma h3{font-weight:700;line-height:1.15;font-family:inherit;font-size:24px;letter-spacing:-.7px;margin:0;color:inherit}\n.tma h3{font-size:16px;letter-spacing:0;margin:12px 0}\n.tma small{display:block;font-size:12px;color:var(--sub);margin-top:5px}\n.tma button,.tma select,.tma input{font:inherit;color:inherit;background:var(--papel);border:1px solid var(--line);border-radius:8px;padding:9px 11px;max-width:100%}\n.tma label{font-size:13px}\n.tma .tabs{justify-content:flex-start;margin:20px 0 12px;gap:6px}\n.tma .tabs button{font-size:13px}\n.tma button.sel,.tma button.wa{background:light-dark(#10634c,#12604b);color:white;font-weight:650;border-color:transparent}\n.tma button:hover{box-shadow:inset 0 0 0 1px currentColor}\n.tma button.link{background:transparent;border:none;text-decoration:underline;text-underline-offset:3px}\n.tma input{width:100%;margin-bottom:14px}\n.tma .item,.tma .tit{display:grid;align-items:center;gap:12px;grid-template-columns:1fr 1.1fr 1.18fr 1.12fr;padding:var(--gap)}\n.tma article{background:var(--papel);border-bottom:1px solid var(--line)}\n.tma .tit{color:var(--sub);font-size:12px;font-weight:600;padding-block:8px}\n.tma strong,.tma b{font-size:15px;display:block}\n.tma .mot{font-weight:600;display:inline-block;font-size:13px;border-radius:6px;padding:5px 8px;color:light-dark(#805318,#ffda92);background:light-dark(#fff1d7,#523b1a)}\n.tma .equipo{color:light-dark(#204e90,#c0ddff);background:light-dark(#e8f2ff,#183c5f)}\n.tma .venta,.tma .notice,.tma .tienda{background:light-dark(#ddf4e9,#214b40);color:var(--ink)}\n.tma .notice{padding:10px;margin-bottom:10px}\n.tma .actions{font-size:12px;justify-content:flex-start;gap:2px}\n.tma .actions button{padding:8px}\n.tma .mesa{margin:0}\n.tma .hist{display:grid;gap:7px;padding:12px;background:var(--bg)}\n.tma .hist>div{justify-self:start;border:1px solid var(--line);padding:7px 12px;border-radius:12px;max-width:90%}\n.tma .hist .tienda{justify-self:end}\n.tma .hist small{margin:0 0 2px}\n.tma .item,.tma .tit{grid-template-columns:1fr 1.1fr 1.2fr 214px 76px}\n.tma .llegada{background:light-dark(#e2f4ef,#12483f);color:light-dark(#075741,#91eed4)}\n.tma .tools{display:flex;align-items:center;justify-content:flex-end}\n.tma .tools button{border:none;background:transparent;width:38px;height:40px;padding:0;font-size:17px}\n.tma .tools .x{color:light-dark(#c6172a,#ff8790);font:25px/1 Arial}\n.tma .tools .x:hover{background:light-dark(#fff1f2,#4a242a)}\n.tma .bar{display:flex;gap:6px;align-items:center;margin-bottom:12px;flex-wrap:wrap}\n.tma .bar input{margin:0;flex:1 1 180px}\n.tma .bar button{font-size:13px}\n.tma .pop{position:fixed;z-index:20;background:var(--papel);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:6px;box-shadow:0 8px 32px #0003;width:min(245px,92vw);max-height:90vh;overflow:auto}\n.tma .pop button{display:block;text-align:left;width:100%;border:none;padding:11px}\n.tma .pop small{padding:5px 11px 8px}\n.tma .pop button:hover{background:var(--bg)}\n.tma .notice{border-radius:10px}\n.tma .demo{margin-top:22px;border-top:1px solid var(--line);padding:13px 0;color:var(--sub);font-size:13px}\n.tma .demo button{margin:6px 0 0 8px}\n.tma .empty{padding:35px;text-align:center;color:var(--sub)}\n.tma article:hover{outline:1px solid var(--line)}\n@container(max-width:940px){.tma .tit{display:none}.tma .item{grid-template-columns:1fr 1fr;padding-right:92px;position:relative}.tma .tools{position:absolute;right:6px;top:6px}.tma .tabs button{flex:auto}}\n@container(max-width:620px){.tma .item{grid-template-columns:1fr;padding:14px;gap:10px}.tma .item>div:first-child{padding-right:85px}.tma .actions{font-size:13px}.tma button,.tma select,.tma .actions button{min-height:44px}.tma input,.tma select{font-size:16px}.tma h2{font-size:21px}.tma .main{padding-top:14px}.tma .tabs{margin-top:10px}.tma article{margin-bottom:8px;border-radius:10px}}\n</style>\n<style>\n.tma .resumen{margin:0 12px 14px;padding:18px;border:1px solid var(--line);border-radius:13px;background:var(--bg);line-height:1.5}\n.tma .rhead{display:flex;justify-content:space-between;align-items:center;gap:6px}\n.tma .rhead small{font-size:11px;font-weight:700;letter-spacing:1.2px}\n.tma .rhead h3{font-size:21px;margin:5px 0 12px}\n.tma .datos{display:grid;grid-template-columns:1.25fr 1fr .8fr;gap:8px}\n.tma .dato{background:var(--papel);padding:13px;border-radius:9px;border:1px solid var(--line)}\n.tma .dato small:first-child{margin:0 0 5px}\n.tma .acuerdo,.tma .paso{margin:12px 0;padding:6px 12px}\n.tma .paso{background:light-dark(#dbf4e9,#18443a);border-left:3px solid #1b9b75;padding:12px;border-radius:5px}\n.tma .resumen summary{cursor:pointer;font-weight:600;font-size:13px}\n.tma .resumen strong{display:inline;font-size:13px}\n.tma .filtros{display:flex;flex-wrap:wrap;align-items:end;gap:8px}\n.tma .filtros input,.tma .filtros select{display:block;margin:4px 0 0;width:100%}\n.tma .filtros label{flex:1 1 135px}\n.tma .pop button[data-action=resumen]{color:light-dark(#095846,#92e7cf);font-weight:700}\n.tma .actions [data-action=resumen]{font-weight:600}\n@container(max-width:620px){.tma .datos{grid-template-columns:1fr}.tma .resumen{margin:0 6px 8px;padding:10px}.tma .rhead h3{font-size:18px}.tma .rhead{align-items:start}}\n</style>\n";
raiz.querySelector('style').insertAdjacentHTML('afterend',"<style>:host{display:block;min-width:0}\n.tma{color-scheme:inherit;--ink:var(--inv-fg-17140f,#302c25);--papel:var(--inv-bg-fff,#fff);--line:var(--inv-line-d8d2c4,#d8d2c4);--bg:var(--inv-bg-faf8f3,#faf8f3);--sub:light-dark(#454f49,#d5dfe4);min-height:0;background:transparent;border-radius:0;font-family:inherit;overflow:visible}\n.tma .brand{display:none}\n.tma .main{padding:0}\n.tma h2{font:700 30px/1.25 Georgia,serif;letter-spacing:normal;padding-left:14px;border-left:4px solid var(--inv-line-b03a2e,#715634)}\n.tma .top small{font-size:14px;margin:7px 0 0 18px}\n.tma button{cursor:pointer}\n.tma .tabs button{font-weight:600;padding:11px 15px}\n.tma button.sel{background:#214e40}\n.tma .bar{margin-bottom:16px}\n.tma .tit,.tma .item,.tma .empty{border:1px solid var(--line);background:var(--papel)}\n.tma .tit{background:var(--bg);border-radius:12px 12px 0 0;color:var(--ink)}.tma input::placeholder{color:var(--sub);opacity:1}\n.tma .item{border-top:0}\n.tma .empty{border-radius:12px;padding:32px 16px}\n.tma .empty strong{display:block;color:var(--ink);font-size:16px;margin-bottom:6px}\n.tma .pop{z-index:99999}\n.tma .demo{font-size:13px}\n.tma .tabs button[data-key=llegada]:not(.sel).nueva{border-color:#39835c;background:#e3f4e9;color:#175139}\n@container(max-width:940px){.tma .item{border:1px solid var(--line);border-radius:10px;margin-bottom:10px}}\n@container(max-width:620px){.tma h2{font-size:24px}.tma .tabs button{padding:8px}.tma .top button{font-size:13px}}\n</style>")
const reloj=()=>Date.now()

tarjetas(raiz)
const el=raiz.querySelector('.mesa')
const estilo=document.createElement('style')
estilo.textContent='.tma .demanda{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0 18px}.tma .demanda small{width:100%;margin-bottom:4px}.tma .demanda button{font-size:13px;padding:7px 11px;white-space:normal;overflow-wrap:anywhere}.tma .tabs{flex-wrap:wrap}.tma .mot.solicitada{background:#fff1cf;color:#674100}'
estilo.textContent+=`
.tma .celular{font-size:16px;font-weight:750;font-variant-numeric:tabular-nums;white-space:nowrap}
.tma .fecha-consulta{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 6px;width:fit-content;max-width:100%;margin-top:7px;padding:4px 9px;border-radius:6px;background:#d9f3ec;color:#075344;font-size:13px;font-weight:600;line-height:1.35}
.tma .fecha-consulta time{font-size:17px;font-weight:800;font-variant-numeric:tabular-nums}
:host-context([data-inv-oscuro="true"]) .tma .fecha-consulta{background:#13483e;color:#bfffea}
`
raiz.append(estilo)
let persona='Irvin',categoria='',abierto='',aviso='',q='',extra=false,filas=[]
const formato=t=>new Date(t).toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric',timeZone:'America/Monterrey'})
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const btn=(act,key,text,cl='',title='')=>'<button type="button" class="'+cl+'" data-action="'+act+'" data-key="'+esc(key)+'" '+(title?'title="'+esc(title)+'" aria-label="'+esc(act==='copiar'?text:title)+'"':'')+'>'+text+'</button>'
const small=x=>'<small>'+esc(x)+'</small>'
const clave=r=>r.id
let filtros={desde:'',hasta:'',producto:'',agente:''},mostrarFiltros=false
function detalleResumen(r){
 const k=clave(r),s=sintetizar(r,reloj()),arch=archivo.has(k)
 const box=(nombre,valor,sub='')=>'<div class="dato">'+small(nombre)+'<b>'+esc(valor)+'</b>'+(sub?small(sub):'')+'</div>'
 const badges=recuperada(r)?' · Venta recuperada':''
 const fechaTexto=diaMX(s.fecha)?formato(s.fecha):'Sin fecha'
 return '<section class="resumen" aria-label="Resumen inteligente"><div class="rhead"><div>'+small('RESUMEN INTELIGENTE'+(folioVisible(r)?' · '+folioVisible(r):'')+badges)+'<h3>'+esc(r.nombre)+'</h3></div>'+btn('resumen',k,'Cerrar resumen','link')+'</div>'+
 '<div class="datos">'+box('Qué busca',s.pieza,s.detalle)+box('Última cotización',s.dinero,s.cotizada?[s.incluye,fechaTexto,s.edad].filter(Boolean).join(' · '):'Sin fecha de cotización')+box('Último mensaje',s.ultimo,s.autor)+'</div>'+
 '<div class="acuerdo"><b>En qué quedaron</b>'+esc(s.acuerdo)+(r.tipo==='llegada'?small('Consulta del '+formato(r.fecha)+' · Disponible desde el '+formato(r.alta)):'')+'</div>'+
 '<div class="paso"><b>'+ (arch?'Archivado':'Siguiente paso')+'</b>'+esc(arch?'Sin seguimiento activo. '+archivo.get(k):s.accion)+'</div>'+
 '<details><summary>Mensajes de respaldo · '+s.citas.length+'</summary>'+s.citas.map(x=>'<p><strong>'+esc(x.de)+'</strong> '+esc(x.texto)+'</p>').join('')+'</details></section>'
}
function fechaFila(r){return r.eventos.findLast(e=>e.tipo==='precio'&&e.de==='tienda')?.ts||r.fecha}
function filtrar(r){
 const d=diaMX(fechaFila(r))
 return (!filtros.desde||d>=filtros.desde)&&(!filtros.hasta||d&&d<=filtros.hasta)&&(!filtros.producto||r.pieza===filtros.producto)&&(!filtros.agente||r.vendedor===filtros.agente)
}
function controles(){
 function opciones(k,nombre,items){
  return '<label>'+nombre+'<select data-f="'+k+'"><option value="">Todos</option>'+[...new Set(items.filter(Boolean))].sort().map(v=>'<option '+(filtros[k]===v?'selected':'')+' value="'+esc(v)+'">'+esc(v)+'</option>').join('')+'</select></label>'
 }
 const fecha=k=>'<label>'+(k==='desde'?'Desde':'Hasta')+'<input type="date" data-f="'+k+'" value="'+esc(filtros[k])+'"></label>'
 return mostrarFiltros?'<div class="filtros">'+fecha('desde')+fecha('hasta')+opciones('producto','Pieza',filas.map(r=>r.pieza))+opciones('agente','Vendedor o línea',filas.map(r=>r.vendedor))+btn('limpiar','','Limpiar')+'</div>'+small('Por fecha de cotización o, si no hubo precio, de consulta.'):''
}
function borrarFiltros(){filtros={desde:'',hasta:'',producto:'',agente:''}}
function cambiarFiltro(e){
 if(!e.target.dataset.f)return
 filtros[e.target.dataset.f]=e.target.value
 abierto='';render()
}
el.addEventListener('change',cambiarFiltro)
function balance(){
 const n=new Set(filas.filter(r=>filtrar(r)&&recuperada(r)).map(r=>r.ventaId)).size
 return categoria==='venta'?'<div class="notice">'+esc(n===1?'1 venta recuperada':n+' ventas recuperadas')+small('Tras seguimiento, respuesta y pago conciliado. Incluye archivadas.')+'</div>':''
}


const normal=x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const detalle=r=>'<div class="hist">'+(r.origenSolicitud?small('Síntesis de la consulta · Abre WhatsApp para ver la conversación original.'):'')+r.eventos.map(e=>'<div class="'+(e.de==='cliente'?'cliente':'tienda')+'">'+small(e.de==='cliente'?r.nombre:r.vendedor)+esc(e.texto)+'</div>').join('')+(r.tipo==='llegada'?small('Revisar compatibilidad antes de ofrecer · '+r.unidad+' · '+r.ficha.marca+' · '+(r.ficha.motor||r.ficha.paso||r.ficha.terminacion||'')):'')+'</div>'
function fila(r){
 const folio=folioVisible(r)
 const k=clave(r),l=r.tipo==='llegada',a=archivo.has(k)
 const identidad=r.celularVisible
  ?esc(r.etiquetaCliente)+' · <span class="celular">'+esc(r.celularVisible)+'</span>'
  :esc(r.nombre)
 const dia=diaMX(r.fecha)
 const consulta=dia?'<div class="fecha-consulta">Preguntó el <time datetime="'+esc(dia)+'">'+esc(formato(r.fecha))+'</time></div>':small('Fecha por confirmar')
 const personaHtml='<strong>'+identidad+'</strong>'+(l||r.origenSolicitud
  ?consulta+(folio?small(folio):'')
  :small((folio?folio+' · ':'')+(r.tipo==='venta'?'Venta · '+edadMX(r.pagadaEn,reloj()):edadMX(fechaFila(r),reloj()))))
 const pieza='<b>'+esc(r.pieza)+'</b>'+(r.origenSolicitud&&!l&&r.referencia?'':small(r.origenSolicitud?(l?'Posible coincidencia · '+r.unidad:r.modelo?'Consulta sin surtir':'Confirmar modelo en WhatsApp'):l?r.ficha.marca+' · '+(r.ficha.motor||r.ficha.paso||r.ficha.terminacion||'')+' · '+r.unidad:r.tipo==='equipo'?'Pendiente del equipo':sintetizar(r,reloj()).dinero))
 const motivo='<span class="mot '+r.tipo+'">'+esc(l?(r.origenSolicitud?'Revisar llegada · ':'Llegó el ')+formato(r.alta):r.motivo)+'</span>'+(l?small(r.resumen):'')+(a?small(archivo.get(k)):'')
 const acciones=btn('abrir',k,abierto===k?'Cerrar chat':'Ver chat','link')+btn('copiar',k,'Copiar respuesta inteligente','link',sugerencia(r))+(lector?'':a?btn('restaurar',k,'Restaurar'):r.tipo==='venta'?'':btn('whatsapp',k,r.ocupadoHasta>Date.now()?'En atención hasta '+new Date(r.ocupadoHasta).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}):'Contestar por WhatsApp ↗','wa'))
 const tools=btn('menu',k,'⋯','','Opciones de '+r.nombre)+(lector||a?'':btn('archivar',k,'×','x','Archivar a '+r.nombre))
 return '<article data-id="'+esc(k)+'" tabindex="0"><div class="item"><div>'+personaHtml+'</div><div>'+pieza+'</div><div>'+motivo+'</div><div class="actions">'+acciones+'</div><div class="tools">'+tools+'</div></div>'+(abierto==='resumen:'+k?detalleResumen(r):abierto===k?detalle(r):'')+'</article>'
}
let grupo=''
function grupos(lista){
 const piezas=new Map()
 for(const r of lista){
  const familia=r.grupo||r.pieza
  if(!piezas.has(familia))piezas.set(familia,new Set())
  piezas.get(familia).add(r.telefono)
 }
 const total=new Set(lista.map(r=>r.telefono)).size
 return '<div class="demanda">'+small('Clientes distintos por pieza · '+total+' en esta vista. Si entra una pieza compatible, el chat pasa a Ya llegó.')+
 [...piezas].sort((a,b)=>b[1].size-a[1].size||a[0].localeCompare(b[0],'es')).map(([nombre,clientes])=>btn('grupo',nombre,esc(nombre)+' · '+clientes.size,grupo===nombre?'sel':'')).join('')+'</div>'
}
function entrada(r,stock,altas){
 if(!r.modelo||!stock||stock.revision!==altas?.revision||r.familia==='puertas'&&!r.lado)return
 const limpia=x=>normal(String(x||'')).replace(/[^a-z0-9]+/g,' ').trim()
 const alias=x=>limpia(x).replace(/\bkw\b/g,'kenworth').replace(/\bcat\b/g,'caterpillar').replace(/\b(dd|t|isx|c|w|serie) (\d+)/g,'$1$2')
 for(const [id,p] of Object.entries(stock.piezas)){
  if(!(altas.altas[id]>r.negativa)||limpia(p.familia)!==r.familia)continue
  const tokens=alias([p.titulo,p.motor,p.marca,p.modelo,p.anio].join(' ')).split(' ')
  if(!(' '+tokens.join(' ')+' ').includes(' '+alias(r.modelo)+' ')||r.anio&&!tokens.includes(r.anio)||r.marca&&!tokens.includes(alias(r.marca)))continue
  const lados=['piloto','copiloto'].filter((_,i)=>(i?['derecha','derecho','copiloto','pasajero']:['izquierda','izquierdo','piloto','chofer']).some(x=>tokens.includes(x)))
  if(r.lado&&(lados.length!==1||lados[0]!==limpia(r.lado)))continue
  return {...r,tipo:'llegada',alta:altas.altas[id],unidad:id,ficha:{marca:p.titulo,motor:r.modelo},resumen:'Coinciden familia y modelo. Confirma la compatibilidad antes de ofrecer.'}
 }
}
// Casos, archivo y existencias llegan por separado. Respetar la primera interacción.
let apertura=true
const fijarVista=()=>{apertura=false}
for(const evento of ['click','input','change','contextmenu'])el.addEventListener(evento,fijarVista,true)
function render(){
 el.style.setProperty('--gap','14px')
 const por=distribuir(filas,archivo,clave,filtrar)
 const orden=ordenarSecciones(por)
 if(apertura){
  categoria=orden[0]
  if(stock&&altas?.revision===stock.revision)apertura=false
 }
 const numero=/^\+?[\d\s().-]+$/.test(q.trim())?q.replace(/\D/g,''):''
 const filtrado=por(categoria).filter(r=>[r,...(r.otros||[])].some(o=>(numero&&o.telefonoVerificado===true&&/^52[2-9][0-9]{9}$/.test(o.telefono||'')&&String(o.telefono).includes(numero))||normal([o.nombre,o.pieza,o.folio,o.unidad,o.ficha?.motor,o.ficha?.marca].join(' ')).includes(normal(q.trim())))).sort((a,b)=>Number(!!b.prioridad)-Number(!!a.prioridad))
 if(grupo&&!filtrado.some(r=>(r.grupo||r.pieza)===grupo))grupo=''
 const listado=grupo?filtrado.filter(r=>(r.grupo||r.pieza)===grupo):filtrado
 const tab=k=>botonSeccion(btn,k,por(k).length,categoria)
 const cabecera='<div class="brand">TRACTOPARTES MAGAÑA <span>Mesa de ventas</span></div><div class="main"><div class="top"><div><h2>Seguimiento de clientes</h2>'+small(persona==='Irvin'?'Línea de Irvin':'Línea compartida · Raúl y Daniel')+(lector?small('Solo consulta'):'')+'</div>'+btn('alternar','','Probar con ejemplos')+'</div>'
 const tabla='<div class="tit"><span>Cliente y consulta</span><span>'+(['llegada','solicitada'].includes(categoria)?'Pieza solicitada':'Pieza y precio')+'</span><span>'+(categoria==='llegada'?'Llegada y acuerdo':'Motivo')+'</span><span>Acciones</span></div>'
 el.innerHTML=cabecera+'<div class="tabs">'+orden.map(tab).join('')+'</div><div class="bar"><input type="search" aria-label="Buscar" placeholder="Buscar cliente, teléfono, pieza o folio">'+btn('filtros','','Filtros'+(Object.values(filtros).some(Boolean)?' •':''))+tab('archivo')+'</div>'+controles()+balance()+(categoria==='solicitada'?grupos(filtrado):'')+'<div aria-live="polite">'+(aviso?'<div class="notice">'+aviso+btn('cerrar','','Cerrar','link')+'</div>':'')+'</div>'+(!local?'':'')+(listado.length?tabla+listado.map(r=>mostrarFila(r,fila,abierto,clave)).join(''):'<div class="empty">'+(q?'Sin coincidencias':categoria==='llegada'?'<strong>Sin coincidencias nuevas</strong>Cuando entre una pieza solicitada, aquí aparecerán el cliente y su consulta.':!filas.length?'<strong>Sin seguimientos por ahora</strong>WhatsApp pendiente de conexión. Los ejemplos se mantienen separados.':'Sin registros en esta vista')+'</div>')+'<div class="demo">'+(lector?'Solo consulta · Línea compartida':'La × archiva sin borrar. Clic derecho o ⋯ para más opciones.')+'</div></div>'
 if(por('llegada').length)el.querySelector('[data-key=llegada]').classList.add('nueva')
 el.querySelector('input[type=search]').value=q
 el.querySelectorAll('[data-action="tipo"]').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('sel'))))
}
function cerrarMenu(e){
 const pop=el.querySelector('.pop')
 if(pop&&(e?.type!=='scroll'||pop.dataset.posicion!==scrollX+','+scrollY))pop.remove()
}
function menu(k,x,y){
 cerrarMenu()
 const r=filas.find(r=>clave(r)===k)
 if(!r)return
 const pop=document.createElement('div')
 pop.className='pop'
 pop.dataset.posicion=scrollX+','+scrollY
 pop.innerHTML=small(r.nombre)+btn('resumen',k,'Resumen inteligente')+btn('copiar',k,'Copiar respuesta inteligente','',sugerencia(r))+btn('abrir',k,abierto===k?'Cerrar chat':'Ver chat')+(lector?'':archivo.has(k)?btn('restaurar',k,'Restaurar'):((r.tipo==='venta'?'':btn('llamada',k,'✓ Resuelto por llamada')+btn('atendido',k,'✓ Ya lo atendí'))+btn('archivar',k,'Archivar registro')))
 el.append(pop)
 pop.style.left=Math.max(4,Math.min(x,innerWidth-pop.offsetWidth-8))+'px'
 pop.style.top=Math.max(4,Math.min(y,innerHeight-pop.offsetHeight-8))+'px'
 pop.querySelector('button').focus({preventScroll:true})
}
escucharUI(document,'pointerdown',e=>{if(!e.composedPath().includes(el.querySelector('.pop')))cerrarMenu()})
escucharUI(document,'keydown',e=>{if(e.key==='Escape')cerrarMenu()})
escucharUI(window,'scroll',cerrarMenu)
el.oncontextmenu=e=>{const row=e.target.closest('article');if(row){e.preventDefault();menu(row.dataset.id,e.clientX,e.clientY)}}
el.oninput=e=>{if(e.target.type==='search'){grupo='';q=e.target.value;const pos=e.target.selectionStart;render();const campo=el.querySelector('input[type=search]');campo.focus();campo.setSelectionRange(pos,pos)}}
el.onclick=async e=>{
 const b=e.target.closest('button');if(!b)return
 const {action:a,key:k}=b.dataset,r=filas.find(r=>clave(r)===k)
 if(a==='alternar'){raiz.host.dispatchEvent(new Event('alternar'));return}
 if(lector&&['archivar','atendido','llamada','whatsapp','restaurar'].includes(a))return
 if(a==='copiar'&&r){cerrarMenu();vistaRespuesta(el,sugerencia(r));return}
 if(a==='menu'){const box=b.getBoundingClientRect();return menu(k,box.right-245,box.bottom)}
 aviso=''
 if(a==='filtros')mostrarFiltros=!mostrarFiltros
 if(a==='limpiar'){borrarFiltros();grupo=q=''}
 if(a==='resumen'&&r)abierto=abierto==='resumen:'+k?'':'resumen:'+k
 if(a==='grupo'){grupo=grupo===k?'':k;abierto=''}
 if(a==='tipo'){categoria=k;grupo=abierto=q=''}
 if(r){
  if(a==='abrir')abierto=abierto===k?'':k
  if(a==='whatsapp'){
   if(!/^52[2-9][0-9]{9}$/.test(r.telefono||'')||r.telefonoVerificado!==true)aviso='Sin número verificado'
   else if(r.ocupadoHasta>Date.now())aviso='Otro equipo está atendiendo a este cliente.'
   else if(api&&!pendiente){
    pendiente=true
    const w=window.open('about:blank','_blank')
    try{
     if(!w)throw Error('ventana')
     w.opener=null
     await api.tomar(k)
     if(fin||!actual||!filas.some(f=>clave(f)===k&&f.telefono===r.telefono&&f.telefonoVerificado===true)||archivo.has(k))throw Error()
     if(w.closed){aviso='Ventana cerrada. Vuelve a intentar abrir WhatsApp.'}
     else{
      const movil=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
      w.location.replace((movil?'https://wa.me/':'https://web.whatsapp.com/send?phone=')+r.telefono)
      aviso='Reservado diez minutos. Verifica tu línea. Si no abre, busca +'+r.telefono+' en WhatsApp. Sin envío automático.'
     }
    }catch{w?.close();aviso=w?'No se pudo reservar. Revisa si otro vendedor ya lo atiende.':'El navegador bloqueó la ventana.'}
    finally{pendiente=false}
   }
  }
  if(['archivar','atendido','llamada','restaurar'].includes(a)){
   if(!api||pendiente)return
   pendiente=true
   try{
    await api.guardar(k,a==='restaurar'?'activo':a,r.version)
    abierto=''
    aviso=a==='restaurar'?'Registro restaurado':'Registro archivado '+btn('restaurar',k,'Deshacer','link')
   }catch{aviso='No se guardó el cambio. Comprueba la conexión y la última versión.'}
   finally{pendiente=false}
  }
 }
 if(actual&&!fin)render()
}
let reintento,archivo=new Map(),local=true,pendiente=false,actual=null,api=null,fin=false,stock=null,altas=null
function escucharUI(obj,tipo,fn){if(!soloCuenta)obj.addEventListener(tipo,fn,{signal:control.signal})}
// Solo presentación de la línea autorizada. El chat y el teléfono original no cambian.
function conCelular(r){
 const fila={...r,celularVisible:''}
 if(r.telefonoVerificado!==true||!/^52[2-9][0-9]{9}$/.test(r.telefono||''))return fila
 const celular='+'+r.telefono
 const nombre=String(r.nombre||'').trim()
 if(nombre.replace(/\D/g,'').includes(celular.slice(3)))return fila
 const etiquetaCliente=!nombre||/^WhatsApp\s*·\s*\d{4}$/i.test(nombre)?'WhatsApp':nombre
 return {...fila,etiquetaCliente,celularVisible:celular,nombre:etiquetaCliente+' · '+celular}
}
function refrescar(){
 if(fin)return
 if(!actual){contar(null);abierto='';aviso='';el.textContent='Verificando sesión y conexión…';filas=[];archivo.clear();return}
 persona=actual.linea==='Irvin'?'Irvin':'Raúl'
 archivo=new Map()
 const motivos={archivar:'Archivado',atendido:'Ya atendido',llamada:'Resuelto por llamada'}
 for(const c of actual.casos)if(Object.hasOwn(motivos,c.estadoArchivo))archivo.set(c.id,motivos[c.estadoArchivo])
 filas=actual.casos.filter(c=>!c.cerrado&&!c.baja&&c.estado!=='sinStock'&&Array.isArray(c.eventos)&&['cliente','equipo','venta'].includes(c.tipo)&&c.validado===true)
 {
  const pedidos=actual.casos.filter(r=>r.fuente==='faltantes-v1'&&r.linea===actual.linea&&r.tipo==='solicitada'&&r.validado&&r.vigente&&!r.cerrado&&!r.baja&&!r.venta&&!r.avisado&&r.estado==='sinStock'&&Array.isArray(r.eventos)&&r.telefonoVerificado)
  for(const pedido of pedidos.sort((a,b)=>b.fecha-a.fecha)){
   const r={...pedido,origenSolicitud:true}
   filas.push(entrada(r,stock,altas)||r)
  }
 }
 if(stock&&altas?.revision===stock.revision)filas.push(...recuperados(actual.casos.filter(c=>c.fuente!=='faltantes-v1'&&c.estado==='sinStock'&&Array.isArray(c.eventos)),stock,altas,persona))
 const todas=distribuir(filas,archivo,clave,()=>true)
 contar(['pendientes','cliente','solicitada','llegada'].reduce((n,k)=>n+todas(k).length,0))
 if(soloCuenta){
  // Las solicitudes ya cuentan aunque pasen a Ya llegó. Solo el formato anterior requiere catálogo.
  if(actual.casos.some(c=>c.estado==='sinStock'&&c.fuente!=='faltantes-v1'&&c.ficha))iniciarStock()
  return
 }
 filas=filas.map(r=>{
  const fila=conCelular(r)
  if(!fila.origenSolicitud||!fila.referencia)return fila
  return {...fila,grupo:fila.grupo||fila.pieza,pieza:fila.pieza+' · '+fila.referencia}
 })
 render()
 if((!stock||altas?.revision!==stock.revision)&&el.querySelector('.main'))el.querySelector('.main').append('Ya llegó pendiente de verificar existencias.')
}
const ref=db.ref('catalogo_disponible')
const fechas=db.ref('mesa_v1/altas')
function recibirFechas(snap){
 const v=snap.val()
 altas=v&&{revision:v.revision,altas:v.altas||{}}
 refrescar()
}
function recibir(snap){
 try{stock=enriquecer(snap.val())}catch{stock=null}
 refrescar()
}
function cerrar(){
 if(fin)return
 contar(null);fin=true;clearTimeout(reintento);api?.cerrar();control.abort();ref.off('value',recibir);fechas.off('value',recibirFechas);raiz.replaceChildren();actual=null;filas=[];archivo.clear()
}
let iniciado=false
function iniciarStock(){
 if(iniciado||fin||signal.aborted||!api)return
 iniciado=true
 fechas.on('value',recibirFechas,()=>{altas=null;refrescar()})
 function conectarStock(){
  if(fin)return
  ref.on('value',recibir,()=>{if(!fin){stock=null;refrescar();reintento=setTimeout(conectarStock,30000)}})
 }
 conectarStock()
}
try{
 api=await conectarMesa(auth,db,v=>{actual=v;refrescar()},()=>{cerrar();raiz.textContent='Acceso interrumpido'},supervision)
 if(signal.aborted||fin){api.cerrar();cerrar();return}
 signal.addEventListener('abort',cerrar,{once:true})
 if(soloCuenta)refrescar()
 else iniciarStock()
 return cerrar
}catch(e){cerrar();raiz.textContent='No hay acceso a esta línea';throw e}

}

const auth=firebase.auth()
let limpiar=()=>{}
function nodo(tipo,txt=''){const n=document.createElement(tipo);n.textContent=txt;return n}
function montar(host,linea,practica,control){
 const raiz=host.attachShadow({mode:'open'})
 raiz.innerHTML="<div id=\"tma-oportunidades\"><div class=\"tma mesa\" aria-label=\"Mesa de ventas\"></div></div>\n<style>\n.tma{color-scheme:light dark;--ink:light-dark(#153c36,#eaf6ef);--papel:light-dark(#fff,#1b302e);--bg:light-dark(#f6f6ef,#112321);--line:light-dark(#d9e1db,#425854);--sub:light-dark(#536962,#b2cac2);font:14px/1.4 -apple-system,BlinkMacSystemFont,Arial,sans-serif;color:var(--ink);background:var(--bg);border-radius:14px;overflow:hidden;container-type:inline-size;min-height:755px}\n.tma *{box-sizing:border-box;overflow-wrap:anywhere;min-width:0}\n.tma .brand,.tma .top,.tma .actions,.tma .tabs,.tma .notice{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}\n.tma .brand{background:light-dark(#123f39,#0b3731);color:#fff;padding:17px 4%;font-size:12px;font-weight:750;letter-spacing:1px}\n.tma .brand span{color:#ffe3a9;font-weight:500;letter-spacing:0}\n.tma .main{padding:22px 3%}\n.tma h2,.tma h3{font-weight:700;line-height:1.15;font-family:inherit;font-size:24px;letter-spacing:-.7px;margin:0;color:inherit}\n.tma h3{font-size:16px;letter-spacing:0;margin:12px 0}\n.tma small{display:block;font-size:12px;color:var(--sub);margin-top:5px}\n.tma button,.tma select,.tma input{font:inherit;color:inherit;background:var(--papel);border:1px solid var(--line);border-radius:8px;padding:9px 11px;max-width:100%}\n.tma label{font-size:13px}\n.tma .tabs{justify-content:flex-start;margin:20px 0 12px;gap:6px}\n.tma .tabs button{font-size:13px}\n.tma button.sel,.tma button.wa{background:light-dark(#10634c,#12604b);color:white;font-weight:650;border-color:transparent}\n.tma button:hover{box-shadow:inset 0 0 0 1px currentColor}\n.tma button.link{background:transparent;border:none;text-decoration:underline;text-underline-offset:3px}\n.tma input{width:100%;margin-bottom:14px}\n.tma .item,.tma .tit{display:grid;align-items:center;gap:12px;grid-template-columns:1fr 1.1fr 1.18fr 1.12fr;padding:var(--gap)}\n.tma article{background:var(--papel);border-bottom:1px solid var(--line)}\n.tma .tit{color:var(--sub);font-size:12px;font-weight:600;padding-block:8px}\n.tma strong,.tma b{font-size:15px;display:block}\n.tma .mot{font-weight:600;display:inline-block;font-size:13px;border-radius:6px;padding:5px 8px;color:light-dark(#805318,#ffda92);background:light-dark(#fff1d7,#523b1a)}\n.tma .equipo{color:light-dark(#204e90,#c0ddff);background:light-dark(#e8f2ff,#183c5f)}\n.tma .venta,.tma .notice,.tma .tienda{background:light-dark(#ddf4e9,#214b40);color:var(--ink)}\n.tma .notice{padding:10px;margin-bottom:10px}\n.tma .actions{font-size:12px;justify-content:flex-start;gap:2px}\n.tma .actions button{padding:8px}\n.tma .mesa{margin:0}\n.tma .hist{display:grid;gap:7px;padding:12px;background:var(--bg)}\n.tma .hist>div{justify-self:start;border:1px solid var(--line);padding:7px 12px;border-radius:12px;max-width:90%}\n.tma .hist .tienda{justify-self:end}\n.tma .hist small{margin:0 0 2px}\n.tma .item,.tma .tit{grid-template-columns:1fr 1.1fr 1.2fr 214px 76px}\n.tma .llegada{background:light-dark(#e2f4ef,#12483f);color:light-dark(#075741,#91eed4)}\n.tma .tools{display:flex;align-items:center;justify-content:flex-end}\n.tma .tools button{border:none;background:transparent;width:38px;height:40px;padding:0;font-size:17px}\n.tma .tools .x{color:light-dark(#c6172a,#ff8790);font:25px/1 Arial}\n.tma .tools .x:hover{background:light-dark(#fff1f2,#4a242a)}\n.tma .bar{display:flex;gap:6px;align-items:center;margin-bottom:12px;flex-wrap:wrap}\n.tma .bar input{margin:0;flex:1 1 180px}\n.tma .bar button{font-size:13px}\n.tma .pop{position:fixed;z-index:20;background:var(--papel);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:6px;box-shadow:0 8px 32px #0003;width:min(245px,92vw);max-height:90vh;overflow:auto}\n.tma .pop button{display:block;text-align:left;width:100%;border:none;padding:11px}\n.tma .pop small{padding:5px 11px 8px}\n.tma .pop button:hover{background:var(--bg)}\n.tma .notice{border-radius:10px}\n.tma .demo{margin-top:22px;border-top:1px solid var(--line);padding:13px 0;color:var(--sub);font-size:13px}\n.tma .demo button{margin:6px 0 0 8px}\n.tma .empty{padding:35px;text-align:center;color:var(--sub)}\n.tma article:hover{outline:1px solid var(--line)}\n@container(max-width:940px){.tma .tit{display:none}.tma .item{grid-template-columns:1fr 1fr;padding-right:92px;position:relative}.tma .tools{position:absolute;right:6px;top:6px}.tma .tabs button{flex:auto}}\n@container(max-width:620px){.tma .item{grid-template-columns:1fr;padding:14px;gap:10px}.tma .item>div:first-child{padding-right:85px}.tma .actions{font-size:13px}.tma button,.tma select,.tma .actions button{min-height:44px}.tma input,.tma select{font-size:16px}.tma h2{font-size:21px}.tma .main{padding-top:14px}.tma .tabs{margin-top:10px}.tma article{margin-bottom:8px;border-radius:10px}}\n</style>\n<style>\n.tma .resumen{margin:0 12px 14px;padding:18px;border:1px solid var(--line);border-radius:13px;background:var(--bg);line-height:1.5}\n.tma .rhead{display:flex;justify-content:space-between;align-items:center;gap:6px}\n.tma .rhead small{font-size:11px;font-weight:700;letter-spacing:1.2px}\n.tma .rhead h3{font-size:21px;margin:5px 0 12px}\n.tma .datos{display:grid;grid-template-columns:1.25fr 1fr .8fr;gap:8px}\n.tma .dato{background:var(--papel);padding:13px;border-radius:9px;border:1px solid var(--line)}\n.tma .dato small:first-child{margin:0 0 5px}\n.tma .acuerdo,.tma .paso{margin:12px 0;padding:6px 12px}\n.tma .paso{background:light-dark(#dbf4e9,#18443a);border-left:3px solid #1b9b75;padding:12px;border-radius:5px}\n.tma .resumen summary{cursor:pointer;font-weight:600;font-size:13px}\n.tma .resumen strong{display:inline;font-size:13px}\n.tma .filtros{display:flex;flex-wrap:wrap;align-items:end;gap:8px}\n.tma .filtros input,.tma .filtros select{display:block;margin:4px 0 0;width:100%}\n.tma .filtros label{flex:1 1 135px}\n.tma .pop button[data-action=resumen]{color:light-dark(#095846,#92e7cf);font-weight:700}\n.tma .actions [data-action=resumen]{font-weight:600}\n@container(max-width:620px){.tma .datos{grid-template-columns:1fr}.tma .resumen{margin:0 6px 8px;padding:10px}.tma .rhead h3{font-size:18px}.tma .rhead{align-items:start}}\n</style>\n<style>:host{display:block;min-width:0}button{cursor:pointer}.tma{min-height:0}.tma .brand{gap:12px}.tma .pop{z-index:99999}.tma .empty{max-width:520px;margin:auto}</style><style>:host{display:block;min-width:0}\n.tma{color-scheme:inherit;--ink:var(--inv-fg-17140f,#302c25);--papel:var(--inv-bg-fff,#fff);--line:var(--inv-line-d8d2c4,#d8d2c4);--bg:var(--inv-bg-faf8f3,#faf8f3);--sub:light-dark(#454f49,#d5dfe4);min-height:0;background:transparent;border-radius:0;font-family:inherit;overflow:visible}\n.tma .brand{display:none}\n.tma .main{padding:0}\n.tma h2{font:700 30px/1.25 Georgia,serif;letter-spacing:normal;padding-left:14px;border-left:4px solid var(--inv-line-b03a2e,#715634)}\n.tma .top small{font-size:14px;margin:7px 0 0 18px}\n.tma button{cursor:pointer}\n.tma .tabs button{font-weight:600;padding:11px 15px}\n.tma button.sel{background:#214e40}\n.tma .bar{margin-bottom:16px}\n.tma .tit,.tma .item,.tma .empty{border:1px solid var(--line);background:var(--papel)}\n.tma .tit{background:var(--bg);border-radius:12px 12px 0 0;color:var(--ink)}.tma input::placeholder{color:var(--sub);opacity:1}\n.tma .item{border-top:0}\n.tma .empty{border-radius:12px;padding:32px 16px}\n.tma .empty strong{display:block;color:var(--ink);font-size:16px;margin-bottom:6px}\n.tma .pop{z-index:99999}\n.tma .demo{font-size:13px}\n.tma .tabs button[data-key=llegada]:not(.sel).nueva{border-color:#39835c;background:#e3f4e9;color:#175139}\n@container(max-width:940px){.tma .item{border:1px solid var(--line);border-radius:10px;margin-bottom:10px}}\n@container(max-width:620px){.tma h2{font-size:24px}.tma .tabs button{padding:8px}.tma .top button{font-size:13px}}\n</style>"
 const signal=control.signal
 const perfiles=[]
 const reloj=()=>practica?Date.parse('2026-12-15T18:00:00-06:00'):Date.now()
// Piloto. Cada expediente corresponde a una sola pieza, línea y negociación.
// Los indicadores de evidencia son simulados. La interfaz no autoriza usuarios reales.
function permitido(linea, persona){
 return linea==='Irvin' ? persona==='Irvin' :
 linea==='Compartida' && ['Eugenio','Daniel','Raúl','Ricardo'].includes(persona)
}
function evaluar(c, hoy){
 if(!c.lineaVerificada || !c.id || !c.sku || !['Irvin','Compartida'].includes(c.linea) || !c.cliente || !Number.isFinite(hoy))return null
 const eventos=c.eventos
 if(!eventos.length||eventos.some((e,i)=>!Number.isFinite(e.dia)||e.dia>hoy||(i&&eventos[i-1].dia>e.dia)))return null
 const pagos=(c.ventas||[]).filter(v=>v.id&&v.pedido===c.id&&v.cliente===c.cliente&&v.linea===c.linea&&v.sku===c.sku)
 if(pagos.length===1&&pagos[0].conciliada===true&&pagos[0].totalCubierto===true&&pagos[0].vigente===true)
  return {tipo:'venta',motivo:'Pago conciliado · '+pagos[0].id}
 if(pagos.length||c.cerrado||c.incompleto||eventos.some(e=>['rechazo','baja','llamadaResuelta','cancelacion','pagoReportado','comprobante','anticipo','otraPieza'].includes(e.tipo)))return null
 let cliente=false, vendedor=false, coincide=false, precio=false, avance='', promesas=new Map(), desde=null,fecha=null
 for(const e of eventos){
  if(e.tipo==='retomar'){
   if(!Number.isFinite(e.fecha))return null
   fecha=e.fecha
  }
  if(e.de==='cliente'){
   cliente=true;desde=null
   if(e.tipo!=='retomar')fecha=null
   if(e.tipo==='confirmaPieza'&&vendedor)coincide=true
   if(e.tipo==='retomar'&&coincide&&precio)desde=e.dia
   if(coincide&&['envio','constancia','pedido'].includes(e.tipo))avance={envio:'Envió datos de envío',constancia:'Envió constancia fiscal',pedido:'Pidió los datos de pago'}[e.tipo]
   continue
  }
  if(e.de!=='tienda')return null
  vendedor=true
  if(e.tipo==='promesa'){if(!e.tarea||!Number.isFinite(e.fecha))return null;promesas.set(e.tarea,e.fecha)}
  if(e.tipo==='cumple'){promesas.delete(e.tarea);desde=null}
  if(e.tipo==='precio'&&cliente&&e.importe>0)precio=true
  if(e.tipo==='cuenta'&&coincide)avance='Se enviaron datos de pago'
  if(coincide&&precio&&['precio','cuenta','confirmaEnvio','cierreOferta'].includes(e.tipo))desde=e.dia
  if(e.tipo==='seguimiento')return null
 }
 if(!cliente||!vendedor||fecha!=null&&hoy<fecha)return null
 for(const [tarea,vence] of promesas)if(hoy>=vence)return {tipo:'equipo',motivo:tarea}
 if(promesas.size||!coincide||!precio||desde===null||(fecha===null&&hoy<desde+(avance?1:2)))return null
 return {tipo:'cliente',motivo:fecha!==null?'Retomar en la fecha acordada':avance||'Confirmó la pieza y recibió precio',prioridad:!!avance}
}

function diaMX(t){
 if(!Number.isSafeInteger(t)||!Number.isFinite(new Date(t).getTime()))return ''
 return new Date(t).toLocaleDateString('sv-SE',{timeZone:'America/Monterrey'})
}
function edadMX(t,hoy){
 if(!diaMX(t)||!diaMX(hoy)||t>hoy)return 'Fecha por confirmar'
 const d=(Date.parse(diaMX(hoy))-Date.parse(diaMX(t)))/86400000
 return d===0?'Hoy':d===1?'Ayer':'Hace '+d+' días'
}
function proteger(t){
 const s=String(t||'').replace(/\s+/g,' ').trim()
 if(/@|https?:|clabe|domicilio|rfc\b|calle |tarjeta|(?:\d[\s.-]*){9}|cuenta\s*(?:es|n[oú]|:)/i.test(s))return '[Datos omitidos]'
 return s.slice(0,200)
}
function precioMensaje(e){
 if(e.de!=='tienda'||e.moneda&&e.moneda!=='MXN')return null
 const s=proteger(e.texto)
 if(/(?:usd|d[oó]lares|anticipo|abono|dep[oó]sito de|por confirmar|aprox|desde |no cuesta|sin precio|presupuesto|antes |cancel|cotizaci[oó]n vencida|[?])/i.test(s))return null
 const m=[...s.matchAll(/(?:\$\s*|\b(?:total|cuesta|queda en|precio|son)\s*:?\s*)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![\d.,]\d|\d)/gi)]
 if(m.length!==1||/\d\s*(?:o|a|más|\+)\s*\$?\d/i.test(s)||/\d\s*(?:a|o)\s*\d/.test(s))return null
 const n=Number(m[0][1].replaceAll(',','')+'.'+(m[0][2]||'0'))
 if(!n||n>9999999||e.importe!=null&&e.importe!==n)return null
 return n
}
function sintetizar(r,hoy=Date.now()){
 const ev=r.eventos||[],ultimo=ev.at(-1),indicadores=r.evidencia||[]
 const sugerido=ev[indicadores[0]-1]
 const pedido=sugerido?.de==='cliente'&&['pregunta','confirmaPieza'].includes(sugerido.tipo)&&!/\b(?:pago|comprobante|cuenta|factura)\b/i.test(sugerido.texto)?sugerido:ev.find(e=>e.de==='cliente'&&e.tipo==='pregunta')||ev.find(e=>e.de==='cliente')
 const oferta=ev.findLast(e=>e.de==='tienda'&&(e.tipo==='precio'||e.tipo==='retiroPrecio'))
 const monto=oferta&&oferta.tipo==='precio'&&oferta.importe>0?precioMensaje(oferta):null
 const dinero=monto?new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',minimumFractionDigits:Number.isInteger(monto)?0:2}).format(monto)+' MXN':oferta?'Revisar cotización':'Sin cotización registrada'
 const promesa=ev.findLast(e=>e.de==='tienda'&&e.tipo==='promesa'&&e.tarea===r.motivo)
 const avance=ev.findLast(e=>['cuenta','envio','constancia','retomar','pedido'].includes(e.tipo))
 const evidencia=ev[indicadores[2]-1]
 const prueba=promesa||avance||(evidencia?.tipo==='confirmaPieza'?evidencia:ev.findLast(e=>e.de==='cliente'&&e.tipo==='confirmaPieza'))
 const pago=ev.some(e=>['comprobante','anticipo','pagoReportado'].includes(e.tipo))
 let acuerdo,accion
 if(r.tipo==='venta'){
  acuerdo='Pago completo conciliado con el pedido.';accion='Venta cerrada. No insistir.'
 }else if(pago){
  acuerdo='Hay un indicio de pago sin conciliar.';accion='Comprobar el pago antes de contactar.'
 }else if(r.tipo==='llegada'){
  acuerdo=r.resumen||'No había existencia al consultar.';accion='Comparar la pieza '+r.unidad+' con lo solicitado y verificar disponibilidad antes de avisar.'
 }else if(r.tipo==='solicitada'){
  acuerdo=r.resumen;accion='Si encontraste una pieza, confirma modelo y compatibilidad con el cliente antes de ofrecerla.'
 }else if(r.tipo==='equipo'){
  acuerdo='Quedó pendiente de la tienda. '+r.motivo+'.';accion=r.motivo+' y comprobar si ya se resolvió por teléfono.'
 }else{
  acuerdo=({cuenta:'Se enviaron los datos de pago. Falta confirmar si seguirá con la compra.',envio:'El cliente compartió datos de envío. Falta su confirmación.',constancia:'El cliente compartió información fiscal.',retomar:'Se acordó retomar la conversación.',pedido:'Pidió los datos para pagar.'})[avance?.tipo]||'El cliente identificó la pieza y recibió la cotización.'
  accion=!monto?'Revisar el precio antes de retomar.':avance?.tipo==='cuenta'?'Preguntar si pudo realizar el pago o si necesita ayuda.':'Confirmar si aún le interesa la pieza y si falta aclarar algo.'
 }
 const matiz=ev.findLast(e=>e.de==='cliente'&&e.tipo==='confirmaPieza'&&!/^(sí,? )?es[ae]? (la )?pieza\.?$/i.test(e.texto))
 const detalle=matiz&&matiz.texto?.length>20?proteger(matiz.texto):r.ficha?[r.ficha.marca,r.ficha.motor,r.ficha.paso,r.ficha.terminacion].filter(Boolean).join(' · '):r.tipo==='equipo'?'Consulta técnica':pedido&&proteger(pedido.texto)!=='Busco '+r.pieza+'.'?proteger(pedido.texto):'Pieza identificada'
 const incluye=monto?(/\b(sin (?:flete|envío)|más (?:flete|envío)|(?:flete|envío) aparte)\b/i.test(oferta.texto)?'Flete aparte':/\b(con (?:flete|envío)|(?:envío|flete) incluido)\b/i.test(oferta.texto)?'Incluye flete':''):''
 if(promesa&&proteger(promesa.texto)!=='[Datos omitidos]')acuerdo+=' “'+proteger(promesa.texto)+'”'
 if(ultimo?.de==='cliente'&&r.tipo==='cliente'&&ultimo.tipo!=='retomar')accion='Revisar la última respuesta antes de contactar.'
 const citas=[...new Set([pedido,matiz,oferta,prueba,ultimo])].filter(e=>e&&e.texto&&!['cuenta','envio','constancia','comprobante','pagoReportado'].includes(e.tipo)).sort((a,b)=>ev.indexOf(a)-ev.indexOf(b)).map(e=>({de:e.de==='cliente'?'Cliente':'Ventas',texto:proteger(e.texto)}))
 return {pieza:r.pieza,detalle,incluye,autor:ultimo?.de==='cliente'?'Cliente':r.vendedor,dinero,acuerdo,accion,citas,fecha:oferta?.ts||r.fecha,edad:edadMX(oferta?.ts||r.fecha,hoy),ultimo:edadMX(ultimo?.ts,hoy),cotizada:!!oferta?.ts}
}
function recuperada(r){
 if(!Array.isArray(r.eventos)||r.tipo!=='venta'||!r.ventaId||!Number.isSafeInteger(r.pagadaEn))return false
 const t=r.eventos.find(e=>e.tipo==='seguimiento'&&e.de==='tienda'&&e.origen==='mesa'&&e.entregado===true&&e.ts>r.oportunidadEn)
 return !!t&&r.eventos.some(e=>e.de==='cliente'&&e.ts>t.ts&&e.ts<r.pagadaEn&&!['rechazo','baja','comprobante','anticipo'].includes(e.tipo)&&e.tipo==='reanuda')
}

// Entradas del catálogo disponible v2. Una primera carga establece la base.
function validar(s){
 if(!s||s.version!==2||!Number.isSafeInteger(s.revision)||s.revision<=0||
 !Number.isSafeInteger(s.total)||s.total<0||Array.isArray(s.piezas)||typeof(s.piezas??{})!=='object'||
 Object.keys(s.piezas||{}).length!==s.total||Object.values(s.piezas||{}).some(p=>!p?.familia||!p.titulo))
 throw Error('Catálogo incompleto')
}
function actualizar(prev,s){
 validar(s)
 if(prev&&s.revision<=prev.revision)return prev
 const altas=Object.create(null)
 for(const id of Object.keys(s.piezas||{})){
  altas[id]=prev?(prev.altas[id]??s.revision):0
 }
 return {revision:s.revision,altas}
}
function recuperados(hist,s,estado,persona){
 validar(s)
 if(estado.revision!==s.revision)throw Error('Revisión distinta')
 const norm=x=>typeof x==='string'?x.trim().replace(/\s+/g,' ').toLowerCase():''
 const salida=new Map()
 const autorizar=typeof module==='undefined'?permitido:require('./motor.js').permitido
 const pendientes=new Map()
 for(const h of hist){
  if(!h?.id||!autorizar(h.linea,persona))continue
  pendientes.set(JSON.stringify([h.linea,h.id]),h)
 }
 // El último estado de una solicitud sustituye sus versiones previas.
 for(const h of pendientes.values()){
  if(h.lineaVerificada!==true||!h.id||!h.cliente||!h.folio||
    h.estado!=='sinStock'||h.vigente!==true||h.baja||h.incompleto||h.cerrado||h.venta||h.avisado||
    !Number.isSafeInteger(h.fecha)||h.fecha<=0||!h.eventos?.length)continue
  const f=h.ficha
  if(!f||!norm(f.familia)||!norm(f.marca)||!norm(f.titulo)||!['motor','paso','terminacion'].some(k=>norm(f[k])))continue
  const campos=Object.keys(f)
  if(campos.some(k=>!['familia','marca','titulo','motor','paso','terminacion'].includes(k)||!norm(f[k])))continue
  const matches=Object.entries(s.piezas||{}).filter(([id,p])=>estado.altas[id]>h.fecha&&campos.every(k=>norm(f[k])===norm(p[k])))
  if(!matches.length)continue
  matches.sort(([a],[b])=>estado.altas[b]-estado.altas[a])
  const id=matches[0][0],alta=estado.altas[id]
  const key=JSON.stringify([h.linea,h.cliente,campos.sort().map(k=>[k,norm(f[k])])])
  if(salida.has(key)&&salida.get(key).fecha>=h.fecha)continue
  salida.set(key,{...h,tipo:'llegada',alta,unidad:id,motivo:'Disponible en patio',pieza:f.titulo.replace(':',''),vendedor:h.linea==='Irvin'?'Irvin':'Raúl y Daniel'})
 }
 return [...salida.values()].sort((a,b)=>b.alta-a.alta)
}

const ejemplos=[
 ['Mario Salas','Cofre Kenworth T680','FB-342','18,500','cuenta','Sí, es ese cofre. ¿A dónde deposito?','Te paso la cuenta. El total con flete es $18,500.'],
 ['Ana Garza','Radiador Cascadia','WEB-14','6,400','foto','¿Me mandas una foto de las conexiones?','Te la mando hoy por la tarde.'],
 ['Luis Pérez','Tanque de diésel M2','IG-343','8,200','precio','Sí, el de 80 galones con esos soportes.','Te queda en $8,200. Lo tenemos en patio.'],
 ['Rosa Díaz','Turbo Detroit DD15','CAT-8','12,900','venta','Te envié el comprobante.','Recibimos el pago completo.'],
 ['Joel Luna','Espejo Volvo VNL','WEB-20','2,500','entrada','¿Cuánto cuesta?',''],
 ['Sanjuana Ruiz','Eje delantero ProStar','FB-360','21,000','envio','Esa es la pieza. Ya mandé mis datos de envío.','Quedó en $21,000 con envío a Saltillo.'],
 ['Óscar Gil','Compresor DD5','WEB-19','4,600','medidas','¿Qué distancia hay entre los tornillos?','Mañana te confirmo la medida.'],
 ['Hugo López','Caja Eaton Fuller','IG-354','28,000','precio','Sí, es la de 13 velocidades.','Son $28,000 por la caja.'],
 ['Luz Pérez','Cárter Cummins ISX','CAT-10','3,000','venta','Ya quedó el depósito.','Ya se reflejó el pago.']
]
const casos=ejemplos.map(([nombre,pieza,folio,monto,tipo,peticion,respuesta],i)=>{
 const linea=i<5?'Irvin':'Compartida', id=folio,sku=pieza,cliente=nombre
 const vendedor=linea==='Irvin'?'Irvin':'Raúl y Daniel'
 const entrada=(tipo,texto)=>({de:'cliente',tipo,texto,dia:0})
 const salida=(tipo,texto)=>({de:'tienda',tipo,texto,dia:0})
 const eventos=[entrada('pregunta','Busco '+pieza+'.')]
 if(tipo!=='entrada'){
 eventos.push(salida('oferta','Tenemos este modelo. Te mando foto.'),entrada('confirmaPieza',peticion))
 if(['foto','medidas'].includes(tipo))eventos.push({...salida('promesa',respuesta),tarea:tipo==='foto'?'Enviar foto de las conexiones':'Confirmar distancia entre tornillos',fecha:tipo==='foto'?1:2})
 else{
 if(tipo==='envio')eventos.push(entrada('envio','[Datos de envío omitidos]'))
 eventos.push({...salida('precio',tipo==='venta'?'Total $'+monto:respuesta),importe:Number(monto.replace(',',''))})
 if(tipo==='cuenta')eventos.push(salida('cuenta','[Datos bancarios omitidos]'))
 if(tipo==='venta'){eventos[2].texto='Sí, esa es la pieza.';eventos.push(entrada('comprobante',peticion),salida('recibido',respuesta))}
 }}
 const ventas=tipo==='venta'?[{id:'V10'+i,pedido:id,cliente,sku,linea,conciliada:true,vigente:true,totalCubierto:true}]:[]
 const r=evaluar({id,sku,cliente,linea,lineaVerificada:true,eventos,ventas},tipo==='precio'?2:tipo==='medidas'?2:1)
 return r&&{...r,nombre,pieza,folio,monto,vendedor,linea,eventos,dia:tipo==='precio'||tipo==='medidas'?'Hace 2 días hábiles':'Ayer'}
}).filter(Boolean)
const evidencias={"FB-342": [1, 2, 0], "WEB-14": [1, 2, 0], "IG-343": [1, 0, 4], "CAT-8": [1, 2, 0], "FB-360": [1, 2, 0], "WEB-19": [1, 2, 0], "IG-354": [1, 0, 4], "CAT-10": [1, 2, 0]}
for(const r of casos){
 r.fecha=reloj()-(r.tipo==='venta'?7:r.dia==='Ayer'?1:2)*86400000
 r.eventos.forEach((e,i)=>e.ts=r.fecha+i*60000)
 r.evidencia=evidencias[r.folio]||[]
 if(r.tipo==='venta'){
  r.ventaId=r.folio;r.pagadaEn=reloj()-3600000
  if(r.folio==='CAT-8'){
   r.oportunidadEn=r.fecha+86400000
   r.eventos.splice(4,0,{de:'tienda',tipo:'seguimiento',entregado:true,origen:'mesa',texto:'¿Aún necesitas el turbo?',ts:r.fecha+3*86400000},{de:'cliente',tipo:'reanuda',texto:'Sí, me lo llevo.',ts:r.fecha+4*86400000})
  }
  r.eventos.at(-2).ts=r.pagadaEn-60000;r.eventos.at(-1).ts=r.pagadaEn
 }
}
const labels=secciones
tarjetas(raiz)
const el=raiz.querySelector('.mesa')
const persona=linea==='Irvin'?'Irvin':'Raúl';let categoria='',abierto='',aviso='',q='',extra=false,filas=[]
const fecha=d=>Date.parse(d+'T12:00:00-06:00')
// La presentación de resumen se comparte con el candidato de Inventario.
const formato=t=>new Date(t).toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric',timeZone:'America/Monterrey'})
const historial=[
 ['Irvin','Elena Lara','INV-72','2026-10-08','Turbo: HE451','Holset','ISX','¿Me avisas cuando entre el HE451 para ISX?'],
 ['Compartida','Pedro Mora','FB-298','2026-11-04','Turbo: HE451','Holset','ISX','Busco el turbo HE451 para ISX. ¿Me avisan si llega?'],
 ['Irvin','Carlos Ríos','WEB-31','2026-11-21','Radiador: Cascadia','Freightliner','DD15','¿Puedes avisarme si llega el radiador Cascadia DD15?'],
 ['Compartida','Sofía León','IG-276','2026-09-20','Radiador: Cascadia','Freightliner','DD15','Avísame cuando tengan el radiador para Cascadia DD15.']
].map(([linea,nombre,folio,d,titulo,marca,motor,texto],i)=>({linea,nombre,folio,fecha:fecha(d),id:'sol'+i,cliente:'c'+i,lineaVerificada:true,vigente:true,estado:'sinStock',ficha:{familia:i<2?'turbos':'radiadores',titulo,marca,motor},resumen:'Pidió aviso al llegar. No había existencia.',eventos:[{de:'cliente',texto},{de:'tienda',texto:'Por ahora no lo tenemos. Te aviso cuando entre.'}]}))
historial.forEach(h=>h.eventos.forEach(e=>e.ts=h.fecha))
let catalogo={version:2,revision:fecha('2026-12-13'),total:0,piezas:{}},estado=actualizar(null,catalogo)
function cambio(piezas,revision){
 catalogo={version:2,revision,total:Object.keys(piezas).length,piezas}
 estado=actualizar(estado,catalogo)
}
cambio({T213:historial[0].ficha},fecha('2026-12-14'))
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const btn=(act,key,text,cl='',title='')=>'<button type="button" class="'+cl+'" data-action="'+act+'" data-key="'+esc(key)+'" '+(title?'title="'+esc(title)+'" aria-label="'+esc(act==='copiar'?text:title)+'"':'')+'>'+text+'</button>'
const small=x=>'<small>'+esc(x)+'</small>'
const clave=r=>JSON.stringify([r.linea,r.id||r.folio,r.pieza])
const archivo=new Map(),local=true
function guardar(){}
let filtros={desde:'',hasta:'',producto:'',agente:''},mostrarFiltros=false
function detalleResumen(r){
 const k=clave(r),s=sintetizar(r,reloj()),arch=archivo.has(k)
 const box=(nombre,valor,sub='')=>'<div class="dato">'+small(nombre)+'<b>'+esc(valor)+'</b>'+(sub?small(sub):'')+'</div>'
 const badges=recuperada(r)?' · Venta recuperada':''
 const fechaTexto=diaMX(s.fecha)?formato(s.fecha):'Sin fecha'
 return '<section class="resumen" aria-label="Resumen inteligente"><div class="rhead"><div>'+small('RESUMEN INTELIGENTE'+(folioVisible(r)?' · '+folioVisible(r):'')+badges)+'<h3>'+esc(r.nombre)+'</h3></div>'+btn('resumen',k,'Cerrar resumen','link')+'</div>'+
 '<div class="datos">'+box('Qué busca',s.pieza,s.detalle)+box('Última cotización',s.dinero,s.cotizada?[s.incluye,fechaTexto,s.edad].filter(Boolean).join(' · '):'Sin fecha de cotización')+box('Último mensaje',s.ultimo,s.autor)+'</div>'+
 '<div class="acuerdo"><b>En qué quedaron</b>'+esc(s.acuerdo)+(r.tipo==='llegada'?small('Consulta del '+formato(r.fecha)+' · Disponible desde el '+formato(r.alta)):'')+'</div>'+
 '<div class="paso"><b>'+ (arch?'Archivado':'Siguiente paso')+'</b>'+esc(arch?'Sin seguimiento activo. '+archivo.get(k):s.accion)+'</div>'+
 '<details><summary>Mensajes de respaldo · '+s.citas.length+'</summary>'+s.citas.map(x=>'<p><strong>'+esc(x.de)+'</strong> '+esc(x.texto)+'</p>').join('')+'</details></section>'
}
function fechaFila(r){return r.eventos.findLast(e=>e.tipo==='precio'&&e.de==='tienda')?.ts||r.fecha}
function filtrar(r){
 const d=diaMX(fechaFila(r))
 return (!filtros.desde||d>=filtros.desde)&&(!filtros.hasta||d&&d<=filtros.hasta)&&(!filtros.producto||r.pieza===filtros.producto)&&(!filtros.agente||r.vendedor===filtros.agente)
}
function controles(){
 function opciones(k,nombre,items){
  return '<label>'+nombre+'<select data-f="'+k+'"><option value="">Todos</option>'+[...new Set(items.filter(Boolean))].sort().map(v=>'<option '+(filtros[k]===v?'selected':'')+' value="'+esc(v)+'">'+esc(v)+'</option>').join('')+'</select></label>'
 }
 const fecha=k=>'<label>'+(k==='desde'?'Desde':'Hasta')+'<input type="date" data-f="'+k+'" value="'+esc(filtros[k])+'"></label>'
 return mostrarFiltros?'<div class="filtros">'+fecha('desde')+fecha('hasta')+opciones('producto','Pieza',filas.map(r=>r.pieza))+opciones('agente','Vendedor o línea',filas.map(r=>r.vendedor))+btn('limpiar','','Limpiar')+'</div>'+small('Por fecha de cotización o, si no hubo precio, de consulta.'):''
}
function borrarFiltros(){filtros={desde:'',hasta:'',producto:'',agente:''}}
function cambiarFiltro(e){
 if(!e.target.dataset.f)return
 filtros[e.target.dataset.f]=e.target.value
 abierto='';render()
}
el.addEventListener('change',cambiarFiltro)
function balance(){
 const n=new Set(filas.filter(r=>filtrar(r)&&recuperada(r)).map(r=>r.ventaId)).size
 return categoria==='venta'?'<div class="notice">'+esc(n===1?'1 venta recuperada':n+' ventas recuperadas')+small('Tras seguimiento, respuesta y pago conciliado. Incluye archivadas.')+'</div>':''
}


const normal=x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const detalle=r=>'<div class="hist">'+r.eventos.map(e=>'<div class="'+e.de+'">'+small(e.de==='cliente'?r.nombre:r.vendedor)+esc(e.texto)+'</div>').join('')+(r.tipo==='llegada'?small('Revisar compatibilidad antes de ofrecer · '+r.unidad+' · '+r.ficha.marca+' · '+r.ficha.motor):'')+'</div>'
function fila(r){
 const folio=folioVisible(r)
 const k=clave(r),l=r.tipo==='llegada',a=archivo.has(k)
 const personaHtml='<strong>'+esc(r.nombre)+'</strong>'+small((folio?folio+' · ':'')+(l?'Preguntó el '+formato(r.fecha):(r.tipo==='venta'?'Venta · '+edadMX(r.pagadaEn,reloj()):edadMX(fechaFila(r),reloj()))))
 const pieza='<b>'+esc(r.pieza)+'</b>'+small(l?r.ficha.marca+' · '+r.ficha.motor+' · '+r.unidad:r.tipo==='equipo'?'Pendiente del equipo':sintetizar(r,reloj()).dinero)
 const motivo='<span class="mot '+r.tipo+'">'+esc(l?'Llegó el '+formato(r.alta):r.motivo)+'</span>'+(l?small(r.resumen):'')+(a?small(archivo.get(k)):'')
 const acciones=btn('abrir',k,abierto===k?'Cerrar chat':'Ver chat','link')+btn('copiar',k,'Copiar respuesta inteligente','link',sugerencia(r))+(a?btn('restaurar',k,'Restaurar'):r.tipo==='venta'?'':btn('whatsapp',k,'Simular respuesta','wa'))
 const tools=btn('menu',k,'⋯','','Opciones de '+r.nombre)+(a?'':btn('archivar',k,'×','x','Archivar a '+r.nombre))
 return '<article data-id="'+esc(k)+'" tabindex="0"><div class="item"><div>'+personaHtml+'</div><div>'+pieza+'</div><div>'+motivo+'</div><div class="actions">'+acciones+'</div><div class="tools">'+tools+'</div></div>'+(abierto==='resumen:'+k?detalleResumen(r):abierto===k?detalle(r):'')+'</article>'
}
function render(){
 el.style.setProperty('--gap','14px')
 const llegadas=recuperados(historial,catalogo,estado,persona)
 const solicitudes=historial.filter(r=>permitido(r.linea,persona)&&!llegadas.some(l=>l.id===r.id)).map(r=>({...r,tipo:'solicitada',pieza:r.ficha.titulo,motivo:'Sin existencia',vendedor:persona}))
 filas=practica?[...casos.filter(r=>permitido(r.linea,persona)),...llegadas,...solicitudes]:[]
 const por=distribuir(filas,archivo,clave,filtrar)
 const orden=ordenarSecciones(por)
 if(!categoria)categoria=orden[0]
 const listado=por(categoria).filter(r=>[r,...(r.otros||[])].some(o=>normal([o.nombre,o.pieza,o.folio,o.unidad,o.ficha?.motor,o.ficha?.marca].join(' ')).includes(normal(q.trim())))).sort((a,b)=>Number(!!b.prioridad)-Number(!!a.prioridad))
 const tab=k=>botonSeccion(btn,k,por(k).length,categoria)
 const cabecera='<div class="brand">TRACTOPARTES MAGAÑA <span>'+(practica?'Práctica · Datos ficticios':'Mesa de ventas')+'</span></div><div class="main"><div class="top"><div><h2>Seguimiento de clientes</h2>'+small(persona==='Irvin'?'Línea de Irvin':'Línea compartida · Raúl y Daniel')+'</div>'+btn('alternar','',practica?'Salir de práctica':'Probar con ejemplos')+'</div>'
 const tabla='<div class="tit"><span>Cliente y consulta</span><span>'+(categoria==='llegada'?'Pieza solicitada':'Pieza y precio')+'</span><span>'+(categoria==='llegada'?'Llegada y acuerdo':'Motivo')+'</span><span>Acciones</span></div>'
 el.innerHTML=cabecera+(practica?'<div class="notice">Los ejemplos son ficticios y se reinician al salir.</div>':'')+'<div class="tabs">'+orden.map(tab).join('')+'</div><div class="bar"><input type="search" aria-label="Buscar" placeholder="Buscar cliente, pieza o folio">'+btn('filtros','','Filtros'+(Object.values(filtros).some(Boolean)?' •':''))+tab('archivo')+'</div>'+controles()+balance()+'<div aria-live="polite">'+(aviso?'<div class="notice">'+aviso+btn('cerrar','','Cerrar','link')+'</div>':'')+'</div>'+(!local?small('Archivo temporal. Este navegador no permite guardarlo.'):'')+(listado.length?tabla+listado.map(r=>mostrarFila(r,fila,abierto,clave)).join(''):'<div class="empty">'+(q?'Sin coincidencias':practica?'Sin registros en esta vista':'WhatsApp pendiente de conexión. Puedes explorar la mesa con ejemplos ficticios.')+'</div>')+(practica?'<div class="demo">La × archiva sin borrar. Clic derecho o ⋯ para más opciones.'+(['llegada','solicitada'].includes(categoria)?'<br>Prueba de inventario '+btn('simular','',extra?'Simular salida del radiador':'Simular llegada de radiador'):'')+'</div>':'')+'</div>'
 el.querySelector('input[type=search]').value=q
 el.querySelectorAll('[data-action="tipo"]').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('sel'))))
}
function cerrarMenu(e){
 const pop=el.querySelector('.pop')
 if(pop&&(e?.type!=='scroll'||pop.dataset.posicion!==scrollX+','+scrollY))pop.remove()
}
function menu(k,x,y){
 cerrarMenu()
 const r=filas.find(r=>clave(r)===k)
 if(!r)return
 const pop=document.createElement('div')
 pop.className='pop'
 pop.dataset.posicion=scrollX+','+scrollY
 pop.innerHTML=small(r.nombre)+btn('resumen',k,'Resumen inteligente')+btn('copiar',k,'Copiar respuesta inteligente','',sugerencia(r))+btn('abrir',k,abierto===k?'Cerrar chat':'Ver chat')+(archivo.has(k)?btn('restaurar',k,'Restaurar'):((r.tipo==='venta'?'':btn('llamada',k,'✓ Resuelto por llamada')+btn('atendido',k,'✓ Ya lo atendí'))+btn('archivar',k,'Archivar registro')))
 el.append(pop)
 pop.style.left=Math.max(4,Math.min(x,innerWidth-pop.offsetWidth-8))+'px'
 pop.style.top=Math.max(4,Math.min(y,innerHeight-pop.offsetHeight-8))+'px'
 pop.querySelector('button').focus({preventScroll:true})
}
document.addEventListener('pointerdown',e=>{if(!e.composedPath().includes(el.querySelector('.pop')))cerrarMenu()},{signal})
document.addEventListener('keydown',e=>{if(e.key==='Escape')cerrarMenu()},{signal})
window.addEventListener('scroll',cerrarMenu,{signal})
el.oncontextmenu=e=>{const row=e.target.closest('article');if(row){e.preventDefault();menu(row.dataset.id,e.clientX,e.clientY)}}
el.oninput=e=>{if(e.target.type==='search'){q=e.target.value;const pos=e.target.selectionStart;render();const campo=el.querySelector('input[type=search]');campo.focus();campo.setSelectionRange(pos,pos)}}
el.onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 const {action:a,key:k}=b.dataset,r=filas.find(r=>clave(r)===k)
 if(a==='alternar'){host.dispatchEvent(new Event('alternar'));return}
 if(a==='copiar'&&r){cerrarMenu();vistaRespuesta(el,sugerencia(r));return}
 if(a==='menu'){const box=b.getBoundingClientRect();return menu(k,box.right-245,box.bottom)}
 aviso=''
 if(a==='filtros')mostrarFiltros=!mostrarFiltros
 if(a==='limpiar'){borrarFiltros();q=''}
 if(a==='resumen'&&r)abierto=abierto==='resumen:'+k?'':'resumen:'+k
 if(a==='tipo'){categoria=k;abierto=q=''}
 if(a==='simular'){
  extra=!extra
  cambio(extra?{T213:historial[0].ficha,R320:historial[2].ficha}:{T213:historial[0].ficha},Math.max(catalogo.revision+1,fecha('2026-12-15')))
  abierto=q=''
 }
 if(r){
  if(a==='abrir')abierto=abierto===k?'':k
  if(['archivar','llamada','atendido'].includes(a)){
   archivo.set(k,{archivar:'Archivado',llamada:'Resuelto por llamada',atendido:'Ya atendido'}[a]);guardar();abierto=''
   aviso=esc(r.nombre)+' · '+archivo.get(k)+(r.tipo==='venta'?'. La venta se conserva.':'')+btn('restaurar',k,'Deshacer','link')
  }
  if(a==='restaurar'){archivo.delete(k);guardar();abierto='';aviso='Restaurado en '+labels[seccion(r)]}
  if(a==='whatsapp')aviso='Práctica sin envío. No se abrió WhatsApp.'
 }
 render()
}
render()

}
auth.onAuthStateChanged(user=>{
 limpiar()
 if(!user)return
 const correo=(user.email||'').toLowerCase()
 const supervisor=(user.uid==='VpVqQnP6OvSlDjGrpiOw5Dp9sLA2'&&correo==='kenotractopartes@gmail.com')||
  (user.uid==='RIAeemlrBHdz6jsS2cf7maJnMpw2'&&correo==='ricardotractopartes@gmail.com')
 if(!supervisor&&!esCuentaIrvin(user)&&correo!=='raultractopartes@gmail.com')return
 const cierres=(supervisor?['Compartida','Irvin']:[null]).map(linea=>crearSeccion(user,linea))
 limpiar=()=>{for(const cerrar of cierres)cerrar?.()}
})
function crearSeccion(user,supervision){
 const individual=esCuentaIrvin(user)
 const vista=supervision==='Irvin'?'seguimientos-irvin':'seguimientos'
 const titulo='💬 Seguimientos'+(supervision?(supervision==='Irvin'?' · Irvin':' · Raúl y Daniel'):'')
 const nav=document.querySelector('body>nav button[data-view="salidas"]')
 const base=document.getElementById('view-salidas')
 if(!nav||!base||document.getElementById('view-'+vista))return
 const b=nodo('button',titulo),panel=nodo('section')
 b.type='button';b.dataset.view=vista
 panel.id='view-'+vista;panel.className='view'
 const ajuste=nodo('style','main:has(#view-'+vista+'.active){max-width:none;width:100%;box-sizing:border-box}')
 document.head.append(ajuste)
 nav.after(b);base.after(panel)
 let active=true,ref=null,cb=null,control,contador
 const lector=!!supervision
 const actualizar=signal=>n=>{
  if(!signal.aborted&&active&&auth.currentUser?.uid===user.uid)b.textContent=titulo+(n==null?'':' ('+n+')')
 }
 function contarFuera(){
  contador?.abort()
  contador=new AbortController()
  const signal=contador.signal
  montarMesa(nodo('div').attachShadow({mode:'open'}),auth,firebase.database(),signal,lector,actualizar(signal),true,supervision).catch(()=>actualizar(signal)(null))
 }
 const valido=()=>active&&auth.currentUser?.uid===user.uid&&panel.classList.contains('active')
 function stop(){
  control?.abort()
  if(ref)ref.off('value',cb)
  ref=null;panel.replaceChildren()
 }
 function abrir(practica){
  stop()
  if(!valido())return
  control=new AbortController()
  const signal=control.signal
  const host=nodo('div'),legacy=nodo('div')
  panel.append(host,legacy)
  if(!practica){
   const root=host.attachShadow({mode:'open'})
   root.textContent='Conectando con la mesa…'
   contador?.abort()
   montarMesa(root,auth,firebase.database(),signal,lector,actualizar(signal),false,supervision).catch(()=>actualizar(signal)(null))
  }else{contarFuera();montar(host,supervision||(individual?'Irvin':'Compartida'),practica,control)}
  host.addEventListener('alternar',()=>abrir(!practica),{signal})
  if(!individual||practica)return
  // Mantener la lectura privada existente. No pasar datos privados a la práctica.
  ref=firebase.database().ref('seguimientos_vendedor/'+user.uid).limitToLast(100)
  cb=snap=>{
   if(!valido()||signal.aborted)return
   legacy.replaceChildren()
   snap.forEach(child=>{
    const x=child.val()
    if(x?.vendedorUid!==user.uid||x.lineaVerificada!==true||!x.cliente)return
    if(!legacy.childElementCount)legacy.append(nodo('h3','Historial de mi línea'))
    const row=nodo('details')
    row.append(nodo('summary',x.cliente+' · '+(x.pieza||'Pieza por confirmar')),nodo('p',[x.estado,x.ultimoContacto].filter(Boolean).join(' · ')))
    for(const m of Array.isArray(x.mensajes)?x.mensajes:[])if(m?.texto)row.append(nodo('p',(m.entrante?'Cliente':'Irvin')+' · '+m.texto))
    legacy.append(row)
   })
  }
  ref.on('value',cb,()=>{if(valido()&&!signal.aborted)legacy.replaceChildren(nodo('p','No se pudo comprobar el historial. Vuelve a abrir Seguimientos.'))})
 }
 b.onclick=()=>{if(active&&auth.currentUser?.uid===user.uid){showView(vista);abrir(false)}}
 contarFuera()
 const obs=new MutationObserver(()=>{if(active&&control&&!panel.classList.contains('active')){stop();control=null;contarFuera()}})
 obs.observe(panel,{attributes:true,attributeFilter:['class']})
 return ()=>{active=false;obs.disconnect();contador?.abort();stop();if(panel.classList.contains('active'))showView('camiones');panel.remove();ajuste.remove();b.remove()}
}
})()
