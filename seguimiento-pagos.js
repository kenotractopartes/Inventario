(() => {
  const entrada = document.querySelector('#entrada');
  const contenido = document.querySelector('#contenido');
  const consultar = document.querySelector('#consulta');
  const recibir = document.querySelector('#recibir');
  const lista = document.querySelector('#lista');
  const vista = document.querySelector('#vista');
  const salida = document.querySelector('#salir');
  const mensaje = document.querySelector('#mensaje');
  const estados = {recibido: 'Comprobante recibido', revision: 'En revisión', acreditado: 'Pago acreditado por Blanca'};
  const fecha = new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Monterrey',
  });
  const folioValido = /^[A-Z0-9][A-Z0-9_-]{0,39}$/;
  let permisos = null;
  let generacion = 0;
  let solicitud = 0;
  let guardando = false;

  if (!window.firebase || typeof seguimientoFirebaseConfig === 'undefined') {
    mensaje.textContent = 'No se pudo conectar. Revisa tu conexión y recarga.';
    return;
  }
  // La sesión de pagos es independiente de la cuenta compartida de Inventario.
  const app = firebase.initializeApp(seguimientoFirebaseConfig, 'seguimiento-pagos');
  const auth = app.auth();
  const db = app.database();
  const pagos = db.ref('seguimiento_pagos_v1');
  const timestamp = firebase.database.ServerValue.TIMESTAMP;

  function elemento(tag, texto, clase) {
    const nodo = document.createElement(tag);
    nodo.textContent = texto;
    if (clase) nodo.className = clase;
    return nodo;
  }

  function tarjeta({id, pago}, esBlanca) {
    const articulo = elemento('article', '');
    const estado = elemento('span', estados[pago.estado], 'estado');
    const cuando = pago.acreditado?.at ?? pago.revisado?.at ?? pago.recibido;
    estado.dataset.estado = pago.estado;
    articulo.append(elemento('h2', id), estado, elemento('p', 'Actualizado el ' + fecha.format(cuando), 'date'));
    if (esBlanca && pago.estado !== 'acreditado') {
      const revisar = pago.estado === 'recibido';
      const accion = elemento('button', revisar ? 'Iniciar revisión' : 'Confirmar pago acreditado');
      accion.type = 'button';
      accion.addEventListener('click', () => {
        if (!revisar && !window.confirm('¿Confirmas que viste el abono del folio ' + id + ' en Banregio?')) return;
        guardar(id, pago, accion);
      });
      articulo.append(accion);
    }
    return articulo;
  }

  async function cargar() {
    if (!permisos || permisos.rol === 'vendedor') return;
    const anterior = permisos;
    const peticion = ++solicitud;
    const folio = consultar.elements.folio.value.trim().toUpperCase();
    if (folio && !folioValido.test(folio)) {
      mensaje.textContent = 'Escribe un folio de hasta 40 caracteres, con letras, números, guion o guion bajo.';
      return;
    }
    try {
      const esBlanca = anterior.rol === 'blanca';
      const consulta = folio ? pagos.child(folio) : esBlanca
        ? pagos.limitToLast(100) : pagos.orderByChild('recibido').limitToLast(100);
      const resultado = await consulta.get();
      if (permisos !== anterior || peticion !== solicitud) return;
      const filas = [];
      if (folio && resultado.exists()) filas.push({id: folio, pago: resultado.val()});
      if (!folio) resultado.forEach(snap => { filas.push({id: snap.key, pago: snap.val()}); });
      filas.sort((a,b) => b.pago.recibido - a.pago.recibido);
      lista.replaceChildren(...filas.map(fila => tarjeta(fila, esBlanca)));
      if (!filas.length) lista.append(elemento('p', 'No hay comprobantes en esta consulta.'));
    } catch {
      if (permisos !== anterior || peticion !== solicitud) return;
      lista.replaceChildren();
      mensaje.textContent = 'El folio no está disponible para tu acceso o no se pudo completar la consulta.';
    }
  }

  async function guardar(folio, previo, boton) {
    if (guardando || !permisos) return;
    if (!folioValido.test(folio)) {
      mensaje.textContent = 'Revisa el folio. Usa letras, números, guion o guion bajo.';
      return;
    }
    const acceso = permisos;
    guardando = true;
    boton.disabled = true;
    mensaje.textContent = 'Guardando…';
    try {
      if (!previo) {
        await pagos.child(folio).set({vendedor: acceso.uid, estado: 'recibido', recibido: timestamp});
      } else {
        const revision = previo.estado === 'recibido';
        const cambios = revision
          ? {estado:'revision', revisado:{uid:acceso.uid,at:timestamp}}
          : {estado:'acreditado', acreditado:{uid:acceso.uid,at:timestamp}};
        // Las reglas rechazan cambios de estado fuera de secuencia, incluso desde otra pestaña.
        await pagos.child(folio).update(cambios);
      }
      if (permisos !== acceso) return;
      if (!previo) {
        recibir.reset();
        mensaje.textContent = 'Comprobante registrado. Consulta el estado con Dirección antes de liberar la mercancía.';
        return;
      }
      mensaje.textContent = 'Estado guardado.';
      await cargar();
    } catch {
      if (permisos === acceso) {
        await cargar();
        mensaje.textContent = previo
          ? 'No se confirmó el cambio. Revisa el estado actual del folio.'
          : 'No se confirmó el registro. Consulta el folio con Dirección.';
      }
    } finally {
      boton.disabled = false;
      guardando = false;
    }
  }

  async function comprobar(user) {
    const actual = ++generacion;
    permisos = null;
    lista.replaceChildren();
    vista.textContent = '';
    consultar.reset();
    recibir.reset();
    consultar.hidden = true;
    recibir.hidden = true;
    contenido.hidden = true;
    salida.hidden = !user;
    entrada.hidden = !!user;
    mensaje.textContent = user ? 'Comprobando permisos…' : '';
    if (!user) return;
    try {
      const rol = (await db.ref('seguimiento_pagos_roles').child(user.uid).get()).val();
      if (actual !== generacion) return;
      if (rol !== 'blanca' && rol !== 'vendedor' && rol !== 'direccion') {
        mensaje.textContent = 'Esta cuenta aún no tiene acceso a Seguimiento de pagos.';
        return;
      }
      permisos = {uid:user.uid, rol};
      const soloRegistro = rol === 'vendedor';
      consultar.hidden = soloRegistro;
      recibir.hidden = !soloRegistro;
      vista.textContent = {
        blanca: 'Revisión de comprobantes · Blanca',
        vendedor: 'Registro de comprobantes',
        direccion: 'Estados de pago de todos los pedidos · Dirección',
      }[rol];
      contenido.hidden = false;
      mensaje.textContent = soloRegistro
        ? 'Pide a Dirección que confirme el pago antes de liberar la mercancía.'
        : '';
      if (!soloRegistro) await cargar();
    } catch {
      if (actual === generacion) mensaje.textContent = 'No se pudieron comprobar los permisos. Recarga para intentar otra vez.';
    }
  }

  auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).then(() => {
    auth.onAuthStateChanged(comprobar, () => { mensaje.textContent = 'No se pudo verificar la sesión.'; });
  }).catch(() => { mensaje.textContent = 'El navegador no permitió guardar la sesión.'; });
  entrada.addEventListener('submit', async event => {
    event.preventDefault();
    const boton = entrada.querySelector('button');
    boton.disabled = true;
    mensaje.textContent = 'Entrando…';
    try {
      await auth.signInWithEmailAndPassword(entrada.elements.correo.value.trim(), entrada.elements.clave.value);
    } catch {
      mensaje.textContent = 'No se pudo iniciar sesión. Revisa el correo, la contraseña y la conexión.';
    } finally {
      entrada.elements.clave.value = '';
      boton.disabled = false;
    }
  });
  salida.addEventListener('click', () => auth.signOut().catch(() => {
    mensaje.textContent = 'No se pudo cerrar la sesión. Intenta otra vez.';
  }));
  consultar.addEventListener('submit', event => {
    event.preventDefault();
    mensaje.textContent = '';
    cargar();
  });
  consultar.addEventListener('reset', () => setTimeout(() => {
    if (permisos) cargar();
  }, 0));
  recibir.addEventListener('submit', event => {
    event.preventDefault();
    guardar(recibir.elements.folio.value.trim().toUpperCase(), null, recibir.querySelector('button'));
  });
})();
