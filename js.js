// ============================================
//  ASGIS TIENDA - js.js  v4
//  Backend PHP (a.php) + contraseña + categorías dinámicas
//  Los productos, categorías e imágenes se guardan en el SERVIDOR
// ============================================

const API_URL       = 'a.php';
const SESSION_KEY   = 'asgis_admin_ok';

const IMG_DEFAULT = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjI1MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMGEzMDZlIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJNb250c2VycmF0LHNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMjAiIGZpbGw9IiNmNWM1MTgiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGR5PSIuM2VtIj7wn5OzIFNpbiBJbWFnZW48L3RleHQ+PC9zdmc+';

// ------- ESTADO -------
let productos        = [];
let categorias       = [];
let categoriaActual  = 'todos';
let busqueda         = '';
let idAEliminar      = null;
let catAEliminar     = null;
let modoEdicion      = false;
let imagenesActuales = [];   // { url: '...', esNueva: bool, file: File|null }
let imagenesEliminadas = []; // urls de imágenes que se quitaron al editar (para borrar en servidor)
let imagenActiva     = 0;
let accionPendiente  = null;
let guardando        = false;

// ------- INIT -------
document.addEventListener('DOMContentLoaded', () => {
  cargarTodo();
  inicializarEventos();
});

// ============================================================
//  CARGAR DATOS DESDE EL SERVIDOR
// ============================================================

async function cargarTodo() {
  try {
    const res = await fetch(`${API_URL}?accion=obtener`);
    const json = await res.json();
    if (json.ok) {
      productos  = json.data.productos  || [];
      categorias = json.data.categorias || [];
    } else {
      mostrarToast('⚠️ No se pudieron cargar los productos', 'error');
    }
  } catch (err) {
    console.error(err);
    mostrarToast('⚠️ Error de conexión con el servidor (a.php)', 'error');
  }
  renderFiltroCats();
  actualizarSelectCategorias();
  renderProductos();
  renderAdminBtns();
}

// ============================================================
//  GUARDAR EN SERVIDOR
// ============================================================

async function guardarProductosServidor() {
  try {
    const res = await fetch(`${API_URL}?accion=guardar_productos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productos })
    });
    const json = await res.json();
    if (!json.ok) mostrarToast('⚠️ No se pudo guardar en el servidor', 'error');
    return json.ok;
  } catch (err) {
    console.error(err);
    mostrarToast('⚠️ Error de conexión al guardar', 'error');
    return false;
  }
}

async function guardarCategoriasServidor() {
  try {
    const res = await fetch(`${API_URL}?accion=guardar_categorias`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categorias })
    });
    const json = await res.json();
    return json.ok;
  } catch (err) {
    console.error(err);
    mostrarToast('⚠️ Error de conexión al guardar categorías', 'error');
    return false;
  }
}

// Sube un archivo de imagen al servidor, devuelve la URL relativa (ej: uploads/img_123.jpg)
async function subirImagenServidor(file) {
  const fd = new FormData();
  fd.append('imagen', file);
  const res = await fetch(`${API_URL}?accion=subir_imagen`, { method: 'POST', body: fd });
  const json = await res.json();
  if (!json.ok) throw new Error(json.msg || 'Error al subir imagen');
  return json.data.url;
}

// Elimina una imagen física del servidor (si está dentro de /uploads)
async function eliminarImagenServidor(url) {
  try {
    const fd = new FormData();
    fd.append('url', url);
    await fetch(`${API_URL}?accion=eliminar_imagen`, { method: 'POST', body: fd });
  } catch (err) {
    console.error('No se pudo eliminar imagen del servidor:', err);
  }
}

// ============================================================
//  CONTRASEÑA (hash guardado en servidor vía a.php)
// ============================================================

async function sha256(msg) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
}

function estaLogueado() {
  return sessionStorage.getItem(SESSION_KEY) === '1';
}

function cerrarSesion() {
  sessionStorage.removeItem(SESSION_KEY);
  renderAdminBtns();
  renderFiltroCats();
  renderProductos();
  mostrarToast('🔒 Sesión cerrada', 'info');
}

function renderAdminBtns() {
  const existente = document.getElementById('btnCerrarSesion');
  if (estaLogueado()) {
    if (!existente) {
      const btn = document.createElement('button');
      btn.id = 'btnCerrarSesion';
      btn.className = 'btn-cerrar-sesion';
      btn.innerHTML = '<i class="fas fa-lock"></i> Salir';
      btn.addEventListener('click', cerrarSesion);
      document.querySelector('.filtros-bar').appendChild(btn);
    }
  } else {
    if (existente) existente.remove();
  }
  const btnAg = document.getElementById('btnAgregar');
  if (btnAg) btnAg.style.display = estaLogueado() ? 'flex' : 'none';
  renderFiltroCats();
}

function pedirLogin(accion) {
  accionPendiente = accion;
  document.getElementById('loginError').textContent = '';
  document.getElementById('loginPass').value = '';
  abrirModal('modalLogin');
  setTimeout(() => document.getElementById('loginPass').focus(), 200);
}

async function submitLogin(e) {
  e && e.preventDefault();
  const pass = document.getElementById('loginPass').value;
  const hash = await sha256(pass);

  try {
    const res  = await fetch(`${API_URL}?accion=obtener_hash`);
    const json = await res.json();
    const guardado = json.ok ? json.data.hash : null;

    if (hash === guardado) {
      sessionStorage.setItem(SESSION_KEY, '1');
      cerrarModal('modalLogin');
      renderAdminBtns();
      renderProductos();
      mostrarToast('🔓 Acceso de administrador concedido', 'success');
      if (accionPendiente) { accionPendiente(); accionPendiente = null; }
    } else {
      document.getElementById('loginError').textContent = '❌ Contraseña incorrecta.';
      document.getElementById('loginPass').value = '';
      document.getElementById('loginPass').focus();
    }
  } catch (err) {
    document.getElementById('loginError').textContent = '⚠️ Error de conexión con el servidor.';
  }
}

async function submitCambiarPass(e) {
  e.preventDefault();
  const actual  = document.getElementById('cpActual').value;
  const nueva   = document.getElementById('cpNueva').value;
  const repetir = document.getElementById('cpRepetir').value;
  const err     = document.getElementById('cpError');

  if (nueva.length < 6)  { err.textContent = '❌ Mínimo 6 caracteres.'; return; }
  if (nueva !== repetir) { err.textContent = '❌ Las contraseñas no coinciden.'; return; }

  try {
    const res  = await fetch(`${API_URL}?accion=obtener_hash`);
    const json = await res.json();
    const hashActual = await sha256(actual);

    if (hashActual !== json.data.hash) { err.textContent = '❌ Contraseña actual incorrecta.'; return; }

    const hashNueva = await sha256(nueva);
    await fetch(`${API_URL}?accion=guardar_hash`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hash: hashNueva })
    });

    cerrarModal('modalCambiarPass');
    mostrarToast('✅ Contraseña actualizada', 'success');
  } catch (err2) {
    err.textContent = '⚠️ Error de conexión con el servidor.';
  }
}

// ============================================================
//  CATEGORÍAS DINÁMICAS
// ============================================================

function renderFiltroCats() {
  const wrap  = document.getElementById('filtroCats');
  const admin = estaLogueado();
  wrap.innerHTML = '';

  // Botón "Todos"
  const btnTodos = document.createElement('button');
  btnTodos.className = 'cat-btn' + (categoriaActual === 'todos' ? ' active' : '');
  btnTodos.setAttribute('data-cat', 'todos');
  btnTodos.textContent = 'Todos';
  btnTodos.addEventListener('click', () => seleccionarCategoria('todos', btnTodos));
  wrap.appendChild(btnTodos);

  categorias.forEach(cat => {
    const item = document.createElement('div');
    item.className = 'cat-item';

    const btn = document.createElement('button');
    btn.className = 'cat-btn' + (categoriaActual === cat ? ' active' : '');
    btn.setAttribute('data-cat', cat);
    btn.textContent = cat;
    btn.addEventListener('click', () => seleccionarCategoria(cat, btn));
    item.appendChild(btn);

    if (admin) {
      const del = document.createElement('button');
      del.className = 'cat-del-btn';
      del.title = `Eliminar "${cat}"`;
      del.innerHTML = '<i class="fas fa-times"></i>';
      del.addEventListener('click', e => { e.stopPropagation(); solicitarEliminarCategoria(cat); });
      item.appendChild(del);
    }

    wrap.appendChild(item);
  });

  if (admin) {
    const btnAdd = document.createElement('button');
    btnAdd.className = 'cat-add-btn';
    btnAdd.innerHTML = '<i class="fas fa-plus"></i> Nueva';
    btnAdd.addEventListener('click', abrirModalNuevaCat);
    wrap.appendChild(btnAdd);
  }
}

function seleccionarCategoria(cat, btn) {
  document.querySelectorAll('#filtroCats .cat-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  categoriaActual = cat;
  renderProductos();
}

function actualizarSelectCategorias() {
  const sel = document.getElementById('fCategoria');
  if (!sel) return;
  const val = sel.value;
  sel.innerHTML = '<option value="">Seleccionar...</option>';
  categorias.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat; opt.textContent = cat;
    sel.appendChild(opt);
  });
  if (val && categorias.includes(val)) sel.value = val;
}

function abrirModalNuevaCat() {
  document.getElementById('nuevaCatInput').value = '';
  document.getElementById('nuevaCatError').textContent = '';
  abrirModal('modalNuevaCat');
  setTimeout(() => document.getElementById('nuevaCatInput').focus(), 200);
}

async function guardarNuevaCategoria() {
  const nombre = document.getElementById('nuevaCatInput').value.trim();
  const err    = document.getElementById('nuevaCatError');
  if (!nombre) { err.textContent = '⚠️ Escribe el nombre.'; return; }
  if (categorias.map(c => c.toLowerCase()).includes(nombre.toLowerCase())) {
    err.textContent = '⚠️ Ya existe esa categoría.'; return;
  }
  categorias.push(nombre);
  const ok = await guardarCategoriasServidor();
  if (!ok) { categorias.pop(); return; }
  renderFiltroCats();
  actualizarSelectCategorias();
  cerrarModal('modalNuevaCat');
  mostrarToast(`✅ Categoría "${nombre}" agregada`, 'success');
}

function solicitarEliminarCategoria(cat) {
  catAEliminar = cat;
  const usada  = productos.some(p => p.categoria === cat);
  document.getElementById('delCatNombre').textContent = cat;
  document.getElementById('delCatAviso').style.display = usada ? 'block' : 'none';
  document.getElementById('delCatAvisoTxt').textContent = usada
    ? `⚠️ ${productos.filter(p => p.categoria === cat).length} producto(s) perderán esta categoría.` : '';
  abrirModal('modalEliminarCat');
}

async function ejecutarEliminarCategoria() {
  if (!catAEliminar) return;
  const catsAnteriores = [...categorias];
  categorias = categorias.filter(c => c !== catAEliminar);
  const ok = await guardarCategoriasServidor();
  if (!ok) { categorias = catsAnteriores; return; }

  if (categoriaActual === catAEliminar) categoriaActual = 'todos';
  renderFiltroCats();
  actualizarSelectCategorias();
  cerrarModal('modalEliminarCat');
  mostrarToast(`🗑️ Categoría "${catAEliminar}" eliminada`, 'error');
  catAEliminar = null;
}

// ============================================================
//  RENDER PRODUCTOS
// ============================================================

function renderProductos() {
  const grid  = document.getElementById('productosGrid');
  const empty = document.getElementById('emptyState');
  const admin = estaLogueado();

  const filtrados = productos.filter(p => {
    const mc = categoriaActual === 'todos' || p.categoria === categoriaActual;
    const mb = p.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
               (p.descripcion||'').toLowerCase().includes(busqueda.toLowerCase()) ||
               (p.marca||'').toLowerCase().includes(busqueda.toLowerCase());
    return mc && mb;
  });

  grid.innerHTML = '';
  if (!filtrados.length) { empty.style.display = 'flex'; return; }
  empty.style.display = 'none';
  filtrados.forEach(p => grid.appendChild(crearCard(p, admin)));
}

function crearCard(p, admin) {
  const div = document.createElement('div');
  div.className = 'producto-card';
  div.setAttribute('data-id', p.id);

  const imgs    = Array.isArray(p.imagenes) ? p.imagenes : (p.imagen ? [p.imagen] : []);
  const imgSrc  = imgs.length ? imgs[0] : IMG_DEFAULT;
  const stock   = (p.stock !== undefined && p.stock !== null && p.stock !== '') ? p.stock : null;
  const stockClass = parseInt(p.stock) === 0 ? 'card-stock agotado' : 'card-stock';
  const precioFmt  = parseFloat(p.precio).toFixed(2);

  div.innerHTML = `
    <div class="card-img-wrap" onclick="verDetalle('${p.id}')">
      <img src="${imgSrc}" alt="${p.nombre}" onerror="this.src='${IMG_DEFAULT}'"/>
      ${imgs.length > 1 ? `<span class="card-multi-img"><i class="fas fa-images"></i> ${imgs.length}</span>` : ''}
      <span class="card-categoria">${p.categoria||''}</span>
      ${stock !== null ? `<span class="${stockClass}">${parseInt(stock)===0?'Agotado':'Stock: '+stock}</span>` : ''}
    </div>
    <div class="card-body">
      ${p.marca ? `<div class="card-marca">${p.marca}</div>` : ''}
      <div class="card-nombre">${p.nombre}</div>
      <div class="card-desc">${p.descripcion||'Sin descripción disponible.'}</div>
      <div class="card-precio">S/ ${precioFmt} <small>inc. IGV</small></div>
    </div>
    <div class="card-actions">
      <button class="btn-ver" onclick="verDetalle('${p.id}')">
        <i class="fas fa-eye"></i> Ver detalle
      </button>
      ${admin ? `
      <button class="btn-edit" title="Editar" onclick="solicitarEditar('${p.id}')">
        <i class="fas fa-pencil-alt"></i>
      </button>
      <button class="btn-del" title="Eliminar" onclick="solicitarEliminar('${p.id}')">
        <i class="fas fa-trash"></i>
      </button>` : ''}
    </div>
  `;
  return div;
}

// ============================================================
//  ACCIONES CON PROTECCIÓN
// ============================================================

function solicitarAgregar() {
  if (estaLogueado()) abrirModalAgregar();
  else pedirLogin(() => abrirModalAgregar());
}
function solicitarEditar(id) {
  if (estaLogueado()) editarProducto(id);
  else pedirLogin(() => editarProducto(id));
}
function solicitarEliminar(id) {
  if (estaLogueado()) pedirEliminar(id);
  else pedirLogin(() => pedirEliminar(id));
}

// ============================================================
//  MODAL AGREGAR / EDITAR
// ============================================================

function abrirModalAgregar() {
  modoEdicion = false;
  imagenesActuales = [];
  imagenesEliminadas = [];
  document.getElementById('modalTitle').innerHTML = '<i class="fas fa-box"></i> Agregar Producto';
  document.getElementById('productoForm').reset();
  document.getElementById('productoId').value = '';
  actualizarSelectCategorias();
  renderPreviews();
  abrirModal('modalOverlay');
}

function editarProducto(id) {
  const p = productos.find(x => x.id === id);
  if (!p) return;
  modoEdicion = true;
  imagenesEliminadas = [];
  const imgs = Array.isArray(p.imagenes) ? p.imagenes : (p.imagen ? [p.imagen] : []);
  // Marcamos las imágenes existentes como ya subidas (no son archivos nuevos)
  imagenesActuales = imgs.map(url => ({ url, esNueva: false, file: null }));

  document.getElementById('modalTitle').innerHTML = '<i class="fas fa-pencil-alt"></i> Editar Producto';
  document.getElementById('productoId').value   = p.id;
  document.getElementById('fNombre').value      = p.nombre||'';
  document.getElementById('fPrecio').value      = p.precio||'';
  document.getElementById('fStock').value       = p.stock !== undefined ? p.stock : '';
  document.getElementById('fDescripcion').value = p.descripcion||'';
  document.getElementById('fMarca').value       = p.marca||'';
  actualizarSelectCategorias();
  document.getElementById('fCategoria').value   = p.categoria||'';
  renderPreviews();
  abrirModal('modalOverlay');
}

// ============================================================
//  IMÁGENES DESDE PC
// ============================================================

function handleImageInput(input) {
  const files = Array.from(input.files);
  if (!files.length) return;
  const disponibles = 6 - imagenesActuales.length;
  if (disponibles <= 0) { mostrarToast('⚠️ Máximo 6 imágenes', 'info'); input.value=''; return; }

  const aLeer = files.slice(0, disponibles);
  let leidos  = 0;

  aLeer.forEach(file => {
    if (!file.type.startsWith('image/')) { leidos++; return; }
    // Vista previa local con FileReader (no se sube aún hasta guardar)
    const reader = new FileReader();
    reader.onload = e => {
      imagenesActuales.push({ url: e.target.result, esNueva: true, file: file });
      leidos++;
      if (leidos === aLeer.length) renderPreviews();
    };
    reader.readAsDataURL(file);
  });
  input.value = '';
}

function eliminarImagen(idx) {
  const img = imagenesActuales[idx];
  if (img && !img.esNueva) {
    // Era una imagen ya guardada en servidor → marcarla para borrar al guardar
    imagenesEliminadas.push(img.url);
  }
  imagenesActuales.splice(idx, 1);
  renderPreviews();
}

function renderPreviews() {
  const wrap = document.getElementById('imagenesPreview');
  wrap.innerHTML = '';
  imagenesActuales.forEach((img, i) => {
    const item = document.createElement('div');
    item.className = 'img-preview-item';
    item.innerHTML = `
      <img src="${img.url}" alt="img${i}" onerror="this.style.opacity=0.3"/>
      <button type="button" class="img-remove-btn" onclick="eliminarImagen(${i})">
        <i class="fas fa-times"></i>
      </button>
      ${i === 0 ? '<span class="img-principal-badge">Principal</span>' : ''}
      ${img.esNueva ? '<span class="img-nueva-badge">Nueva</span>' : ''}
    `;
    wrap.appendChild(item);
  });
  document.getElementById('imgCount').textContent =
    `${imagenesActuales.length}/6 imagen${imagenesActuales.length!==1?'es':''}`;
}

// ============================================================
//  GUARDAR PRODUCTO (sube imágenes nuevas primero)
// ============================================================

async function guardarProductoForm(e) {
  e.preventDefault();
  if (guardando) return;
  guardando = true;

  const btnGuardar = document.querySelector('#productoForm .btn-guardar');
  const textoOriginal = btnGuardar.innerHTML;
  btnGuardar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';
  btnGuardar.disabled = true;

  try {
    // 1) Subir imágenes nuevas al servidor
    const urlsFinales = [];
    for (const img of imagenesActuales) {
      if (img.esNueva) {
        const url = await subirImagenServidor(img.file);
        urlsFinales.push(url);
      } else {
        urlsFinales.push(img.url);
      }
    }

    // 2) Eliminar del servidor las imágenes que el usuario quitó
    for (const url of imagenesEliminadas) {
      await eliminarImagenServidor(url);
    }

    // 3) Armar el producto
    const id = document.getElementById('productoId').value;
    const nuevo = {
      id:          id || generarId(),
      nombre:      document.getElementById('fNombre').value.trim(),
      categoria:   document.getElementById('fCategoria').value,
      precio:      parseFloat(document.getElementById('fPrecio').value),
      stock:       document.getElementById('fStock').value !== '' ? parseInt(document.getElementById('fStock').value) : '',
      descripcion: document.getElementById('fDescripcion').value.trim(),
      imagenes:    urlsFinales,
      marca:       document.getElementById('fMarca').value.trim(),
      fecha:       modoEdicion ? (productos.find(x=>x.id===id)?.fecha || new Date().toISOString()) : new Date().toISOString()
    };

    // 4) Actualizar lista local y guardar en servidor
    if (modoEdicion) {
      const idx = productos.findIndex(x => x.id === id);
      if (idx !== -1) productos[idx] = nuevo;
    } else {
      productos.unshift(nuevo);
    }

    const ok = await guardarProductosServidor();
    if (!ok) throw new Error('No se pudo guardar el producto');

    mostrarToast(modoEdicion ? '✏️ Producto actualizado' : '✅ Producto agregado', 'success');
    cerrarModalForm();
    renderProductos();

  } catch (err) {
    console.error(err);
    mostrarToast('⚠️ ' + (err.message || 'Error al guardar el producto'), 'error');
  } finally {
    guardando = false;
    btnGuardar.innerHTML = textoOriginal;
    btnGuardar.disabled = false;
  }
}

// ============================================================
//  VER DETALLE CON GALERÍA
// ============================================================

function verDetalle(id) {
  const p = productos.find(x => x.id === id);
  if (!p) return;

  const imgs       = Array.isArray(p.imagenes) ? p.imagenes : (p.imagen ? [p.imagen] : []);
  imagenActiva     = 0;
  const precioFmt  = parseFloat(p.precio).toFixed(2);
  const stockTxt   = (p.stock !== undefined && p.stock !== '') ? p.stock : 'Consultar';
  const waMsg      = encodeURIComponent(`Hola ASGIS, estoy interesado en: *${p.nombre}* (S/ ${precioFmt}). ¿Podría brindarme más información?`);

  const galeria = imgs.length
    ? `<div class="galeria-wrap">
        <div class="galeria-main">
          <img id="galeriaMain" src="${imgs[0]}" alt="${p.nombre}" onerror="this.src='${IMG_DEFAULT}'"/>
          ${imgs.length > 1 ? `
          <button class="gal-arrow gal-prev" onclick="cambiarImagen(-1)"><i class="fas fa-chevron-left"></i></button>
          <button class="gal-arrow gal-next" onclick="cambiarImagen(1)"><i class="fas fa-chevron-right"></i></button>
          <div class="gal-counter" id="galCounter">1 / ${imgs.length}</div>` : ''}
        </div>
        ${imgs.length > 1 ? `
        <div class="galeria-thumbs" id="galeriaThumbs">
          ${imgs.map((s,i) => `<img src="${s}" class="gal-thumb${i===0?' active':''}" onclick="irImagen(${i})" onerror="this.src='${IMG_DEFAULT}'">`).join('')}
        </div>` : ''}
      </div>`
    : `<img src="${IMG_DEFAULT}" class="detalle-img-single"/>`;

  document.getElementById('detalleBody').innerHTML = `
    ${galeria}
    <div class="detalle-info-wrap">
      <span class="detalle-cat">${p.categoria||''}</span>
      <div class="detalle-nombre">${p.nombre}</div>
      ${p.marca ? `<div class="detalle-marca"><i class="fas fa-tag"></i> ${p.marca}</div>` : ''}
      <div class="detalle-desc">${p.descripcion||'Sin descripción disponible.'}</div>
      <div class="detalle-info-row">
        <div class="detalle-info-item">
          <span class="label">Precio</span>
          <span class="value">S/ ${precioFmt}</span>
        </div>
        <div class="detalle-info-item">
          <span class="label">Stock</span>
          <span class="value">${stockTxt}</span>
        </div>
        ${p.categoria ? `<div class="detalle-info-item">
          <span class="label">Categoría</span>
          <span class="value" style="font-size:1rem">${p.categoria}</span>
        </div>` : ''}
      </div>
      <a href="https://wa.me/51997324681?text=${waMsg}" target="_blank" class="btn-cotizar-detalle">
        <i class="fab fa-whatsapp"></i> Cotizar por WhatsApp
      </a>
    </div>
  `;

  window._detalleImgs = imgs;
  document.getElementById('detalleTitle').textContent = p.nombre;
  abrirModal('modalDetalle');
}

function cambiarImagen(dir) {
  const imgs = window._detalleImgs || [];
  if (imgs.length <= 1) return;
  imagenActiva = (imagenActiva + dir + imgs.length) % imgs.length;
  irImagen(imagenActiva);
}

function irImagen(idx) {
  const imgs = window._detalleImgs || [];
  imagenActiva = idx;
  const mainEl = document.getElementById('galeriaMain');
  if (mainEl) mainEl.src = imgs[idx] || IMG_DEFAULT;
  const counter = document.getElementById('galCounter');
  if (counter) counter.textContent = `${idx+1} / ${imgs.length}`;
  document.querySelectorAll('.gal-thumb').forEach((t,i) => t.classList.toggle('active', i===idx));
}

// ============================================================
//  ELIMINAR PRODUCTO (borra también sus imágenes del servidor)
// ============================================================

function pedirEliminar(id) {
  idAEliminar = id;
  abrirModal('modalEliminar');
}

async function ejecutarEliminar() {
  if (!idAEliminar) return;

  const p = productos.find(x => x.id === idAEliminar);
  const productosAnteriores = [...productos];
  productos = productos.filter(x => x.id !== idAEliminar);

  const ok = await guardarProductosServidor();
  if (!ok) { productos = productosAnteriores; return; }

  // Borrar imágenes asociadas del servidor
  if (p && Array.isArray(p.imagenes)) {
    for (const url of p.imagenes) {
      await eliminarImagenServidor(url);
    }
  }

  renderProductos();
  cerrarModal('modalEliminar');
  mostrarToast('🗑️ Producto eliminado', 'error');
  idAEliminar = null;
}

// ============================================================
//  EVENTOS
// ============================================================

function inicializarEventos() {

  document.getElementById('searchInput').addEventListener('input', function() {
    busqueda = this.value; renderProductos();
  });

  document.getElementById('btnAgregar').addEventListener('click', solicitarAgregar);

  // Modal form
  document.getElementById('modalClose').addEventListener('click', cerrarModalForm);
  document.getElementById('btnCancelar').addEventListener('click', cerrarModalForm);
  document.getElementById('modalOverlay').addEventListener('click', function(e) { if(e.target===this) cerrarModalForm(); });
  document.getElementById('productoForm').addEventListener('submit', guardarProductoForm);

  // Imágenes
  document.getElementById('fImagenes').addEventListener('change', function() { handleImageInput(this); });

  // Modal detalle
  document.getElementById('detalleClose').addEventListener('click', () => cerrarModal('modalDetalle'));
  document.getElementById('modalDetalle').addEventListener('click', function(e) { if(e.target===this) cerrarModal('modalDetalle'); });

  // Eliminar producto
  document.getElementById('cancelEliminar').addEventListener('click', () => cerrarModal('modalEliminar'));
  document.getElementById('modalEliminar').addEventListener('click', function(e) { if(e.target===this) cerrarModal('modalEliminar'); });
  document.getElementById('confirmarEliminar').addEventListener('click', ejecutarEliminar);

  // Login
  document.getElementById('loginForm').addEventListener('submit', submitLogin);
  document.getElementById('loginClose').addEventListener('click', () => { cerrarModal('modalLogin'); accionPendiente=null; });
  document.getElementById('modalLogin').addEventListener('click', function(e) { if(e.target===this){ cerrarModal('modalLogin'); accionPendiente=null; }});
  document.getElementById('loginPass').addEventListener('keydown', e => { if(e.key==='Enter') submitLogin(); });

  // Cambiar contraseña
  document.getElementById('cambiarPassForm').addEventListener('submit', submitCambiarPass);
  document.getElementById('cambiarPassClose').addEventListener('click', () => cerrarModal('modalCambiarPass'));
  document.getElementById('modalCambiarPass').addEventListener('click', function(e) { if(e.target===this) cerrarModal('modalCambiarPass'); });
  document.getElementById('btnCambiarPass').addEventListener('click', () => {
    document.getElementById('cpActual').value = '';
    document.getElementById('cpNueva').value  = '';
    document.getElementById('cpRepetir').value = '';
    document.getElementById('cpError').textContent = '';
    cerrarModal('modalLogin');
    abrirModal('modalCambiarPass');
  });

  // Toggle ver contraseña
  document.querySelectorAll('.toggle-pass').forEach(btn => {
    btn.addEventListener('click', function() {
      const inp  = document.getElementById(this.dataset.target);
      const icon = this.querySelector('i');
      if (inp.type === 'password') { inp.type='text'; icon.classList.replace('fa-eye','fa-eye-slash'); }
      else { inp.type='password'; icon.classList.replace('fa-eye-slash','fa-eye'); }
    });
  });

  // Hamburger
  document.getElementById('hamburger').addEventListener('click', function() {
    document.getElementById('mobileMenu').classList.toggle('open');
  });

  // Modal nueva categoría
  document.getElementById('btnGuardarCat').addEventListener('click', guardarNuevaCategoria);
  document.getElementById('nuevaCatInput').addEventListener('keydown', e => { if(e.key==='Enter'){ e.preventDefault(); guardarNuevaCategoria(); }});
  document.getElementById('nuevaCatClose').addEventListener('click', () => cerrarModal('modalNuevaCat'));
  document.getElementById('modalNuevaCat').addEventListener('click', function(e){ if(e.target===this) cerrarModal('modalNuevaCat'); });

  // Modal eliminar categoría
  document.getElementById('confirmarEliminarCat').addEventListener('click', ejecutarEliminarCategoria);
  document.getElementById('cancelEliminarCat').addEventListener('click', () => cerrarModal('modalEliminarCat'));
  document.getElementById('modalEliminarCat').addEventListener('click', function(e){ if(e.target===this) cerrarModal('modalEliminarCat'); });
}

// ============================================================
//  HELPERS
// ============================================================

function abrirModal(id) {
  document.getElementById(id).classList.add('open');
  document.body.style.overflow = 'hidden';
}
function cerrarModal(id) {
  document.getElementById(id).classList.remove('open');
  document.body.style.overflow = '';
}
function cerrarModalForm() {
  cerrarModal('modalOverlay');
  imagenesActuales = [];
  imagenesEliminadas = [];
  document.getElementById('productoForm').reset();
  renderPreviews();
}
function generarId() {
  return 'p_' + Date.now() + '_' + Math.random().toString(36).substr(2,6);
}
function mostrarToast(msg, tipo='success') {
  const ex = document.querySelector('.toast');
  if (ex) ex.remove();
  const t = document.createElement('div');
  t.className = `toast ${tipo}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => {
    t.style.cssText = 'opacity:0;transform:translateX(80px);transition:all 0.3s ease';
    setTimeout(() => t.remove(), 300);
  }, 2800);
}
