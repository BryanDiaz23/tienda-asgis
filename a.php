<?php
/* ============================================================
   ASGIS TIENDA — a.php
   Backend simple: guarda productos/categorías en JSON
   y las imágenes como archivos reales en /uploads
   ============================================================ */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit; }

// ------- RUTAS DE ARCHIVOS -------
$DATA_DIR     = __DIR__ . '/data';
$UPLOADS_DIR  = __DIR__ . '/uploads';
$PRODUCTS_FILE = $DATA_DIR . '/productos.json';
$CATS_FILE     = $DATA_DIR . '/categorias.json';

// ------- CREAR CARPETAS SI NO EXISTEN -------
if (!is_dir($DATA_DIR))    { mkdir($DATA_DIR, 0755, true); }
if (!is_dir($UPLOADS_DIR)) { mkdir($UPLOADS_DIR, 0755, true); }

// ------- VALORES POR DEFECTO -------
$CATS_DEFAULT = ['Seguridad', 'Electricidad', 'Infraestructura', 'Cableado', 'Otros'];
$PRODUCTOS_DEMO = [
  [
    'id' => 'demo1', 'nombre' => 'Cámara IP Domo 4MP', 'categoria' => 'Seguridad',
    'precio' => 189.90, 'stock' => 12,
    'descripcion' => 'Cámara de seguridad IP tipo domo con resolución 4MP, visión nocturna IR 30m y resistencia IP67.',
    'imagenes' => ['https://asgisperu.com/img/serviciodecamaras1.jpg'],
    'marca' => 'Hikvision', 'fecha' => date('c')
  ],
  [
    'id' => 'demo2', 'nombre' => 'Panel de Control Incendios', 'categoria' => 'Seguridad',
    'precio' => 450.00, 'stock' => 4,
    'descripcion' => 'Panel de detección de incendios de 8 zonas, compatible con detectores de humo y calor. Certificado INDECI.',
    'imagenes' => ['https://asgisperu.com/img/indenciosparaindex.jpg'],
    'marca' => 'Notifier', 'fecha' => date('c')
  ],
  [
    'id' => 'demo3', 'nombre' => 'Cable UTP Cat 6 (Caja 305m)', 'categoria' => 'Cableado',
    'precio' => 320.00, 'stock' => 20,
    'descripcion' => 'Cable de red Cat 6 UTP 4 pares, caja de 305 metros, ideal para redes de alta velocidad hasta 1Gbps.',
    'imagenes' => [], 'marca' => 'Belden', 'fecha' => date('c')
  ]
];

// ------- HELPERS DE LECTURA/ESCRITURA -------
function leerJSON($archivo, $default) {
  if (!file_exists($archivo)) {
    file_put_contents($archivo, json_encode($default, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    return $default;
  }
  $contenido = file_get_contents($archivo);
  $data = json_decode($contenido, true);
  return $data !== null ? $data : $default;
}

function guardarJSON($archivo, $data) {
  return file_put_contents($archivo, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)) !== false;
}

function responder($ok, $data = null, $msg = '') {
  echo json_encode(['ok' => $ok, 'data' => $data, 'msg' => $msg], JSON_UNESCAPED_UNICODE);
  exit;
}

// ------- ACCIÓN SOLICITADA -------
$accion = $_GET['accion'] ?? $_POST['accion'] ?? '';

switch ($accion) {

  // ============================================================
  // OBTENER TODO (productos + categorías) — GET
  // ============================================================
  case 'obtener':
    $productos  = leerJSON($PRODUCTS_FILE, $PRODUCTOS_DEMO);
    $categorias = leerJSON($CATS_FILE, $CATS_DEFAULT);
    responder(true, ['productos' => $productos, 'categorias' => $categorias]);
    break;

  // ============================================================
  // GUARDAR LISTA COMPLETA DE PRODUCTOS — POST (JSON)
  // ============================================================
  case 'guardar_productos':
    $input = json_decode(file_get_contents('php://input'), true);
    if (!isset($input['productos']) || !is_array($input['productos'])) {
      responder(false, null, 'Datos inválidos');
    }
    guardarJSON($PRODUCTS_FILE, $input['productos']);
    responder(true, null, 'Productos guardados');
    break;

  // ============================================================
  // GUARDAR LISTA DE CATEGORÍAS — POST (JSON)
  // ============================================================
  case 'guardar_categorias':
    $input = json_decode(file_get_contents('php://input'), true);
    if (!isset($input['categorias']) || !is_array($input['categorias'])) {
      responder(false, null, 'Datos inválidos');
    }
    guardarJSON($CATS_FILE, $input['categorias']);
    responder(true, null, 'Categorías guardadas');
    break;

  // ============================================================
  // SUBIR IMAGEN — POST (multipart/form-data, campo "imagen")
  // Devuelve la URL relativa del archivo guardado
  // ============================================================
  case 'subir_imagen':
    if (!isset($_FILES['imagen']) || $_FILES['imagen']['error'] !== UPLOAD_ERR_OK) {
      responder(false, null, 'No se recibió ninguna imagen válida');
    }

    $archivo = $_FILES['imagen'];

    // Validar tipo de imagen
    $tiposPermitidos = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $tipoReal = $finfo->file($archivo['tmp_name']);
    if (!in_array($tipoReal, $tiposPermitidos)) {
      responder(false, null, 'Tipo de archivo no permitido');
    }

    // Validar tamaño (máx 5MB)
    if ($archivo['size'] > 5 * 1024 * 1024) {
      responder(false, null, 'La imagen supera los 5MB');
    }

    // Generar nombre único
    $ext = strtolower(pathinfo($archivo['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg','jpeg','png','webp','gif'])) { $ext = 'jpg'; }
    $nombreNuevo = 'img_' . time() . '_' . bin2hex(random_bytes(5)) . '.' . $ext;
    $destino = $UPLOADS_DIR . '/' . $nombreNuevo;

    if (!move_uploaded_file($archivo['tmp_name'], $destino)) {
      responder(false, null, 'Error al guardar la imagen en el servidor');
    }

    // URL relativa para guardar en el producto
    $urlRelativa = 'uploads/' . $nombreNuevo;
    responder(true, ['url' => $urlRelativa], 'Imagen subida correctamente');
    break;

  // ============================================================
  // ELIMINAR IMAGEN — POST (campo "url")
  // ============================================================
  case 'eliminar_imagen':
    $url = $_POST['url'] ?? '';
    // Solo permitir borrar archivos dentro de /uploads (seguridad)
    if (strpos($url, 'uploads/') !== 0) { responder(true); } // ignorar URLs externas
    $ruta = __DIR__ . '/' . $url;
    if (file_exists($ruta) && is_file($ruta)) {
      @unlink($ruta);
    }
    responder(true);
    break;

  // ============================================================
  // VERIFICAR / CAMBIAR CONTRASEÑA (hash SHA-256)
  // ============================================================
  case 'obtener_hash':
    $PASS_FILE = $DATA_DIR . '/pass.json';
    $default = ['hash' => hash('sha256', 'asgis2024')];
    $data = leerJSON($PASS_FILE, $default);
    responder(true, ['hash' => $data['hash']]);
    break;

  case 'guardar_hash':
    $input = json_decode(file_get_contents('php://input'), true);
    if (!isset($input['hash'])) { responder(false, null, 'Datos inválidos'); }
    $PASS_FILE = $DATA_DIR . '/pass.json';
    guardarJSON($PASS_FILE, ['hash' => $input['hash']]);
    responder(true, null, 'Contraseña actualizada');
    break;

  default:
    responder(false, null, 'Acción no reconocida');
}
