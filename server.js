require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const { initDatabase } = require('./database');
const routes = require('./routes');

const app = express();
const PORT = process.env.PORT || 3000;
const UPLOADS_DIR = path.resolve(process.env.UPLOADS_DIR || './uploads');

// ---------------------------------------------------------------------------
// Crear carpeta /uploads si no existe
// ---------------------------------------------------------------------------
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  console.log(`[SERVER] Carpeta creada: ${UPLOADS_DIR}`);
} else {
  console.log(`[SERVER] Carpeta uploads ya existe: ${UPLOADS_DIR}`);
}

// ---------------------------------------------------------------------------
// Middlewares globales
// ---------------------------------------------------------------------------
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Log de cada petición entrante
app.use((req, _res, next) => {
  console.log(`[REQUEST] ${req.method} ${req.path}`);
  next();
});

// ---------------------------------------------------------------------------
// Rutas principales
// ---------------------------------------------------------------------------
app.use('/api', routes);

// Ruta raíz informativa
app.get('/', (_req, res) => {
  res.json({
    message: 'API de control de acceso a PDFs',
    endpoints: {
      'POST /api/generate-link': 'Genera enlace de descarga único para un PDF',
      'GET /api/download/:token': 'Descarga el PDF (solo una vez)',
      'GET /api/access-logs': 'Lista todos los registros de acceso',
    },
  });
});

// Manejador global de errores
app.use((err, _req, res, _next) => {
  console.error('[SERVER] Error no controlado:', err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

// ---------------------------------------------------------------------------
// Inicializar BD y arrancar servidor
// ---------------------------------------------------------------------------
initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`\n[SERVER] ✓ Servidor corriendo en http://localhost:${PORT}`);
      console.log(`[SERVER] ✓ Base de datos lista`);
      console.log(`[SERVER] ✓ Carpeta uploads: ${UPLOADS_DIR}\n`);
    });
  })
  .catch((err) => {
    console.error('[SERVER] Error al inicializar la base de datos:', err);
    process.exit(1);
  });
