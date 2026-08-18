# 📦 ASGIS Tienda — Instrucciones de instalación (cPanel)

## Archivos que debes subir

```
tu-carpeta/
├── index.html
├── estilos.css
├── js.js
├── a.php                    ← Backend (NUEVO)
├── logo-electro-asgis.png
├── data/                    ← Carpeta (NUEVA) - se crea sola, pero sube la .htaccess
│   └── .htaccess
└── uploads/                 ← Carpeta (NUEVA) - aquí se guardan las fotos
```

## Pasos en cPanel

### 1. Entrar al Administrador de Archivos
- En cPanel, busca **"Administrador de archivos"** (File Manager)
- Entra a la carpeta **`public_html`**
- Si quieres que la tienda esté en `asgisperu.com/tienda/`, crea ahí una carpeta llamada `tienda` y entra en ella

### 2. Subir los archivos
- Sube **todos los archivos** de esta carpeta (`index.html`, `estilos.css`, `js.js`, `a.php`, el logo)
- Sube también las carpetas `data/` y `uploads/` con su contenido

### 3. Dar permisos a las carpetas (IMPORTANTE)
Para que el servidor pueda **crear y modificar** los archivos de productos e imágenes:

1. Click derecho sobre la carpeta `data` → **"Permisos"** (Permissions / Change Permissions)
2. Pon **755** (o si da error, prueba con **775**)
3. Haz lo mismo con la carpeta `uploads`

### 4. Verificar que funciona
- Abre tu página: `https://asgisperu.com/tienda/index.html` (o donde la hayas subido)
- Deberían cargar los 3 productos de ejemplo
- Inicia sesión con la contraseña: **`asgis2024`**
- Prueba agregar un producto con una foto desde tu PC
- Refresca la página (o ábrela desde tu celular) → la foto debe seguir ahí ✅

## ¿Cómo funciona ahora?

- **Productos y categorías** → se guardan en `data/productos.json` y `data/categorias.json`
- **Imágenes** → se guardan como archivos reales dentro de `uploads/`
- **Todo es visible para cualquier visitante**, sin importar su navegador o dispositivo
- La carpeta `data/` está protegida con `.htaccess` para que nadie pueda ver esos archivos JSON directamente desde el navegador

## Cambiar la contraseña
La contraseña por defecto es **`asgis2024`**. Desde el panel de admin (botón del candado 🔒), haz clic en "¿Cambiar contraseña?" para ponerle una nueva — se guarda también en el servidor.

## Solución de problemas

**"Error de conexión con el servidor (a.php)"**
→ Verifica que `a.php` esté en la misma carpeta que `index.html` y que tu hosting tenga PHP activado (cPanel casi siempre lo tiene).

**"No se pudo guardar en el servidor"**
→ Revisa los permisos de las carpetas `data` y `uploads` (deben ser 755 o 775, escribibles por el servidor).

**Las imágenes no se ven después de subir**
→ Verifica que la carpeta `uploads` se haya subido correctamente y tenga permisos de lectura (755).
