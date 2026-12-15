function formulario(contenedor,busqueda,guardar,privacidad){
 if(typeof guardar!=='function'||privacidad!=='/web/privacidad-piezas.html')throw Error('Falta configurar recepción y aviso')
 const shadow=contenedor.attachShadow({mode:'open'})
 shadow.innerHTML=`<style>
 :host{display:block;color:#201934;font:16px/1.42 system-ui,sans-serif}
 *{box-sizing:border-box}form{padding:10px 17px 18px}
 summary{padding:15px 17px 0;font-size:21px;letter-spacing:-.6px;font-weight:750;color:#321568;list-style:none;pointer-events:none}summary::-webkit-details-marker{display:none}
 p{margin:0 0 12px;color:#524d63;font-size:14px}
 label{display:block;margin:12px 0;font-weight:650}
 input:not([type=checkbox]):not([type=file]),button{display:block;width:100%;padding:12px;border-radius:10px;border:1px solid #c9c4d7;font:inherit;font-weight:400;margin-top:5px;background:white}
 button{background:#351571;color:white;font-weight:700;cursor:pointer;border:none}
 button:disabled{opacity:.65}a{color:#351571;font-size:14px}.check{display:flex;gap:9px;font-size:14px;font-weight:400}.check input{width:19px;height:19px;margin:0;flex:none;accent-color:#351571}
 output{display:block;margin-top:10px;font-weight:650;color:#351571;overflow-wrap:anywhere}
 .opciones{display:flex;gap:8px;margin:6px 0 12px}.opciones button,#quitar{background:#f4f1fa;color:#351571;border:1px solid #dcd3ef;font-size:14px;padding:11px 4px}
 [hidden]{display:none!important}img{max-width:100%;max-height:145px;border-radius:10px}
 </style><details open><summary>Solicita tu pieza</summary>
 <form><p>Envíanos tu solicitud a cualquier hora. Te contactaremos por WhatsApp para confirmar disponibilidad.</p>
 <label>¿Qué pieza buscas?<input required minlength="3" maxlength="180" placeholder="Ej. corte International ProStar 2016"></label>
 <label>WhatsApp a 10 dígitos<input type="tel" autocomplete="tel-national" required inputmode="tel" maxlength="18" placeholder="Ej. 81 1234 5678"></label>
 <strong>Foto de la pieza</strong> · Opcional
 <p>Evita personas, placas y documentos.</p>
 <div class="opciones"><button type="button" id="tomar">Tomar foto</button><button type="button" id="elegir">Elegir de galería</button></div>
 <input type="file" accept="image/*" capture="environment" hidden>
 <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden>
 <img hidden alt="Foto seleccionada"><button hidden type="button" id="quitar">Quitar foto</button>
  <a target="_blank" rel="noopener noreferrer">Aviso de privacidad</a>
 <label class="check"><input type="checkbox" required> Acepto que Tractopartes Magaña use estos datos para contactarme por WhatsApp sobre esta solicitud.</label>
 <button type="submit">Solicitar pieza</button><output aria-live="polite"></output></form></details>`
 const get=s=>shadow.querySelector(s),form=get('form'),button=get('[type=submit]'),out=get('output')
 const [pieza,tel,camara,galeria,acepto]=shadow.querySelectorAll('input')
 get('a').href=privacidad
 pieza.value=String(busqueda||'').slice(0,180)
 const vista=get('img'),quitar=get('#quitar')
 let archivo,procesando=false
 get('#tomar').onclick=()=>camara.click()
 get('#elegir').onclick=()=>galeria.click()
 function limpiar(){
  if(vista.src)URL.revokeObjectURL(vista.src)
  vista.removeAttribute('src');vista.hidden=quitar.hidden=true
  archivo=undefined;id=null;out.textContent=''
 }
 quitar.onclick=limpiar
 for(const control of [camara,galeria])control.onchange=async()=>{
  const file=control.files[0];control.value=''
  if(!file||procesando||ocupado)return
  limpiar();procesando=true;out.textContent='Preparando foto…'
  const opciones=shadow.querySelectorAll('button')
  opciones.forEach(n=>n.disabled=true)
  let url
  try{
   if(!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)||file.size>25000000)throw Error()
   const img=new Image();url=URL.createObjectURL(file);img.src=url;await img.decode()
   const canvas=document.createElement('canvas'),k=Math.min(1,1500/Math.max(img.naturalWidth,img.naturalHeight))
   canvas.width=Math.max(1,Math.round(img.naturalWidth*k));canvas.height=Math.max(1,Math.round(img.naturalHeight*k))
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height)
   const foto=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.84))
   if(!foto||foto.size>5000000)throw Error()
   vista.src=URL.createObjectURL(foto);archivo=foto;vista.hidden=quitar.hidden=false;out.textContent='Foto lista.'
  }catch{out.textContent='No pudimos preparar esa foto. Prueba con JPG o PNG de hasta 25 MB o envía sin foto.'}
  finally{if(url)URL.revokeObjectURL(url);procesando=false;opciones.forEach(n=>n.disabled=false)}
 }
 let id,ocupado=false
 form.oninput=()=>{if(ocupado)return;id=null;out.textContent=''}
 form.onsubmit=async e=>{
  e.preventDefault()
  if(ocupado||procesando||!form.reportValidity())return
  const whatsapp=tel.value.replace(/[ ()-]/g,'').replace(/^\+52/,'')
  if(!/^[2-9]\d{9}$/.test(whatsapp)){out.textContent='Revisa los diez dígitos de tu WhatsApp.';tel.focus();return}
  id ||= crypto.randomUUID()
  const datos={id,whatsapp,pieza:pieza.value.trim(),acepto:acepto.checked}
  ocupado=true;out.textContent='Guardando…'
  for(const c of form.elements) c.disabled=true
  let ok=false
  try{
   const folio=await guardar(datos,archivo,AbortSignal.timeout(18000))
   if(!/^SOL-[0-9A-F]{16}$/.test(folio))throw Error()
   form.reset();limpiar();out.textContent='Recibimos tu solicitud. Folio '+folio;ok=true;button.hidden=true;button.style.display='none'
  }catch{out.textContent='No pudimos confirmar el registro. Conservamos tus datos en esta pantalla para que vuelvas a intentar.'}
  finally{ocupado=ok;if(!ok)for(const c of form.elements)c.disabled=false}
 }
}
const host=document.querySelector('main')
async function enviar(datos,archivo,signal){
 const body=new FormData()
 for(const [k,v] of Object.entries(datos))body.append(k,String(v))
 if(archivo)body.append('foto',archivo,'pieza')
 const r=await fetch('https://gleaming-dolphin-832596.netlify.app/.netlify/functions/solicitudes',{method:'POST',body,signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'})
 if(r.status!==201)throw Error()
 return (await r.json()).folio
}
formulario(host,'',enviar,'/web/privacidad-piezas.html')
const raiz=host.shadowRoot
raiz.querySelector('details').open=true
raiz.querySelector('summary').onclick=e=>e.preventDefault()
addEventListener('message',e=>{
 if(e.source!==parent||!['https://tractopartes.com','https://www.tractopartes.com','https://fotonas.tractopartes.com'].includes(e.origin)||typeof e.data?.piezaTma!=='string')return
 const input=raiz.querySelector('input')
 if(!input.value)input.value=e.data.piezaTma.slice(0,180)
},{once:true})
