(() => {
  const formulario = document.getElementById('consulta-deposito');
  const folioEntrada = formulario.elements.folio;
  const mensaje = document.getElementById('mensaje-deposito');
  const resultado = document.getElementById('resultado-deposito');
  const estados = {
    recibido: 'Comprobante recibido',
    revision: 'En revisión',
    acreditado: 'Pago acreditado por Blanca',
  };

  if (!window.firebase || typeof inventarioAccesoConfig === 'undefined' ||
      typeof seguimientoFirebaseConfig === 'undefined') {
    mensaje.textContent = 'No pudimos conectar con Inventario. Revisa tu conexión y recarga.';
    return;
  }

  const inventario = firebase.initializeApp(inventarioAccesoConfig).auth();
  // Inventario ya abre esta sesión junto a la principal cuando ambas cuentas coinciden.
  // Se observa con el SDK sin leer ni copiar contraseñas o sesiones.
  const appMaura = firebase.initializeApp(seguimientoFirebaseConfig, 'maura');
  const maura = appMaura.auth();
  const db = appMaura.database();
  let inventarioListo = false;
  let mauraLista = false;
  let permiso = null;
  let revision = 0;
  let consulta = 0;

  function sesionVigente(sesion) {
    return sesion && permiso === sesion && inventario.currentUser?.uid === sesion.inventario &&
      maura.currentUser?.uid === sesion.maura;
  }

  async function comprobar() {
    const actual = ++revision;
    permiso = null;
    formulario.hidden = true;
    folioEntrada.value = '';
    resultado.replaceChildren();
    if (!inventarioListo || !mauraLista) return;
    const usuarioInventario = inventario.currentUser;
    const usuarioMaura = maura.currentUser;
    if (!usuarioInventario) {
      mensaje.textContent = 'Abre Inventario e inicia sesión ahí para consultar los depósitos.';
      return;
    }
    if (!usuarioInventario.email || usuarioInventario.email.toLowerCase() !== usuarioMaura?.email?.toLowerCase()) {
      mensaje.textContent = 'La sesión de Inventario todavía no está enlazada a los depósitos. Vuelve a entrar a Inventario con tu cuenta habitual.';
      return;
    }
    mensaje.textContent = 'Comprobando el permiso para consultar depósitos…';
    try {
      const rol = (await db.ref('seguimiento_pagos_roles').child(usuarioMaura.uid).get()).val();
      if (actual !== revision || inventario.currentUser?.uid !== usuarioInventario.uid ||
          maura.currentUser?.uid !== usuarioMaura.uid) return;
      if (rol !== 'direccion' && rol !== 'vendedor' && rol !== 'consulta_inventario') {
        mensaje.textContent = 'Esta cuenta de Inventario no tiene permiso para consultar depósitos.';
        return;
      }
      permiso = {inventario: usuarioInventario.uid, maura: usuarioMaura.uid, rol};
      formulario.hidden = false;
      mensaje.textContent = '';
    } catch {
      if (actual === revision) mensaje.textContent = 'No pudimos comprobar tu acceso. Revisa tu conexión y recarga.';
    }
  }

  function falloSesion() {
    permiso = null;
    revision++;
    formulario.hidden = true;
    resultado.replaceChildren();
    mensaje.textContent = 'No pudimos comprobar tu sesión. Vuelve a Inventario e intenta de nuevo.';
  }

  inventario.onAuthStateChanged(() => {
    inventarioListo = true;
    comprobar();
  }, falloSesion);
  maura.onAuthStateChanged(() => {
    mauraLista = true;
    comprobar();
  }, falloSesion);

  formulario.addEventListener('submit', async event => {
    event.preventDefault();
    const sesion = permiso;
    if (!sesionVigente(sesion)) return;
    const actual = ++consulta;
    const folio = folioEntrada.value.trim().toUpperCase();
    resultado.replaceChildren();
    if (!/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(folio)) {
      mensaje.textContent = 'Usa letras, números, guion o guion bajo en el folio.';
      return;
    }
    mensaje.textContent = 'Consultando depósito…';
    try {
      const snap = await db.ref('seguimiento_pagos_v1').child(folio).child('estado').get();
      if (!sesionVigente(sesion) || actual !== consulta) return;
      const estadoActual = snap.val();
      if (!estadoActual) {
        mensaje.textContent = 'Este folio todavía no tiene un comprobante registrado.';
        return;
      }
      const tarjeta = document.createElement('article');
      const titulo = document.createElement('h2');
      titulo.textContent = folio;
      const estado = document.createElement('span');
      estado.className = 'estado';
      estado.dataset.estado = estadoActual;
      estado.textContent = estados[estadoActual];
      tarjeta.append(titulo, estado);
      resultado.append(tarjeta);
      mensaje.textContent = '';
    } catch (error) {
      if (!sesionVigente(sesion) || actual !== consulta) return;
      mensaje.textContent = sesion.rol === 'vendedor' && error?.code === 'PERMISSION_DENIED'
        ? 'No hay un comprobante de este folio asignado a tu cuenta.'
        : 'No pudimos consultar el depósito. Intenta de nuevo.';
    }
  });

  formulario.addEventListener('reset', () => {
    consulta++;
    resultado.replaceChildren();
    mensaje.textContent = '';
  });
  window.addEventListener('pagehide', () => {
    revision++;
    permiso = null;
    formulario.hidden = true;
    folioEntrada.value = '';
    resultado.replaceChildren();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) comprobar();
  });
})();
