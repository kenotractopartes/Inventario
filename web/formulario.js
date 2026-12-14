const estados='Aguascalientes|Baja California|Baja California Sur|Campeche|Coahuila|Colima|Chiapas|Chihuahua|Ciudad de México|Durango|Guanajuato|Guerrero|Hidalgo|Jalisco|Estado de México|Michoacán|Morelos|Nayarit|Nuevo León|Oaxaca|Puebla|Querétaro|Quintana Roo|San Luis Potosí|Sinaloa|Sonora|Tabasco|Tamaulipas|Tlaxcala|Veracruz|Yucatán|Zacatecas'.split('|')
function formulario(contenedor,busqueda,guardar,privacidad){
 if(typeof guardar!=='function'||privacidad!=='/web/privacidad-piezas.html')throw Error('Falta configurar recepción y aviso')
 const shadow=contenedor.attachShadow({mode:'open'})
 shadow.innerHTML=`<style>
 :host{display:block;margin:1rem 0;color:#201934;font:16px/1.45 system-ui,sans-serif}
 details{border:1px solid #ded7eb;border-radius:12px;background:white}
 summary{padding:16px;font-weight:700;color:#351571;cursor:pointer}
 form{padding:0 16px 16px;max-width:540px}p{margin:0 0 14px;color:#544c61}
 label{display:block;margin:14px 0;font-weight:600}
 input:not([type=checkbox]),select,button{display:block;box-sizing:border-box;width:100%;padding:12px;border-radius:7px;border:1px solid #9286a8;font:inherit;margin-top:6px;background:white}
 button{background:#351571;color:white;font-weight:700;cursor:pointer}
 button:disabled{opacity:.65}a{color:#351571}.check{font-weight:400}output{display:block;margin-top:10px}
 </style><details><summary>¿No encontraste tu pieza?</summary>
 <form><p>Recibimos solicitudes todos los días, las 24 horas. Ventas podrá contactarte por WhatsApp para confirmar disponibilidad.</p>
 <label>¿Qué pieza buscas?<input required minlength="3" maxlength="180" placeholder="Ej. motor ISX 871"></label>
 <label>WhatsApp a 10 dígitos<input type="tel" autocomplete="tel-national" required inputmode="tel" maxlength="18"></label>
 <label>Estado de entrega<select required><option value="">Elige tu estado</option></select></label>
 <label>Foto opcional de la pieza, sin personas, documentos ni placas · JPG o PNG, hasta 5 MB<input type="file" accept="image/jpeg,image/png"></label>
 <a target="_blank" rel="noopener noreferrer">Aviso de privacidad</a>
 <label class="check"><input type="checkbox" required> Acepto que Tractopartes Magaña use estos datos para contactarme por WhatsApp sobre esta solicitud.</label>
 <button type="submit">Solicitar pieza</button><output aria-live="polite"></output></form></details>`
 const get=s=>shadow.querySelector(s),form=get('form'),button=get('button'),out=get('output'),select=get('select')
 const [pieza,tel,foto,acepto]=shadow.querySelectorAll('input')
 get('a').href=privacidad
 pieza.value=String(busqueda||'').slice(0,180)
 estados.forEach((n,i)=>select.add(new Option(n,String(i+1))))
 let id,ocupado=false
 form.oninput=()=>{if(ocupado)return;id=null;out.textContent=''}
 form.onsubmit=async e=>{
  e.preventDefault()
  if(ocupado||!form.reportValidity())return
  const whatsapp=tel.value.replace(/[ ()-]/g,'').replace(/^\+52/,'')
  if(!/^[2-9]\d{9}$/.test(whatsapp)){out.textContent='Revisa los diez dígitos de tu WhatsApp.';tel.focus();return}
  const archivo=foto.files[0]
  if(archivo&&(archivo.size>5000000||!['image/jpeg','image/png'].includes(archivo.type))){out.textContent='Elige una foto JPG o PNG de hasta 5 MB.';return}
  id ||= crypto.randomUUID()
  const datos={id,whatsapp,estado:Number(select.value),pieza:pieza.value.trim(),acepto:acepto.checked}
  ocupado=true;out.textContent='Guardando…'
  for(const c of form.elements) c.disabled=true
  let ok=false
  try{
   const folio=await guardar(datos,archivo,AbortSignal.timeout(18000))
   if(!/^SOL-[0-9A-F]{16}$/.test(folio))throw Error()
   form.reset();out.textContent='Recibimos tu solicitud. Folio '+folio;ok=true;button.hidden=true;button.style.display='none'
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
raiz.querySelector('summary').textContent='Solicita tu pieza'
addEventListener('message',e=>{
 if(e.source!==parent||!['https://tractopartes.com','https://www.tractopartes.com','https://fotonas.tractopartes.com'].includes(e.origin)||typeof e.data?.piezaTma!=='string')return
 const input=raiz.querySelector('input')
 if(!input.value)input.value=e.data.piezaTma.slice(0,180)
},{once:true})
