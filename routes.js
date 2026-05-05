const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');

const db = require('./database');

const UPLOADS_DIR = path.resolve(process.env.UPLOADS_DIR || './uploads');
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

// ---------------------------------------------------------------------------
// POST /api/generate-link
// Genera un token único, añade marca de agua al PDF y guarda el registro en BD
// ---------------------------------------------------------------------------
router.post('/generate-link', async (req, res) => {
  const { user_name, pdf_path } = req.body;

  if (!user_name || !pdf_path) {
    return res.status(400).json({ error: 'Se requieren user_name y pdf_path' });
  }

  const resolvedPdfPath = path.resolve(pdf_path);

  if (!fs.existsSync(resolvedPdfPath)) {
    console.warn(`[ROUTE] PDF no encontrado: ${resolvedPdfPath}`);
    return res.status(404).json({ error: 'El archivo PDF no existe en la ruta indicada' });
  }

  try {
    console.log(`[ROUTE] Generando link para usuario: "${user_name}" — PDF: ${resolvedPdfPath}`);

    const token = uuidv4();
    const outputFileName = `${token}.pdf`;
    const outputFilePath = path.join(UPLOADS_DIR, outputFileName);

    // Leer el PDF original como bytes
    const originalBytes = fs.readFileSync(resolvedPdfPath);
    const pdfDoc = await PDFDocument.load(originalBytes);

    // Preparar datos para la marca de agua
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const now = new Date();
    const dateStr = now.toLocaleString('es-ES', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const watermarkText = `Documento para: ${user_name} | Descargado: ${dateStr}`;
    const fontSize = 11;
    const textWidth = font.widthOfTextAtSize(watermarkText, fontSize);

    // Añadir marca de agua en cada página
    const pages = pdfDoc.getPages();
    for (const page of pages) {
      const { width, height } = page.getSize();
      const margin = 20;

      page.drawText(watermarkText, {
        x: width - textWidth - margin,
        y: margin,
        size: fontSize,
        font,
        color: rgb(0.55, 0.55, 0.55),
        opacity: 0.75,
      });
    }

    // Guardar PDF marcado en /uploads
    const markedBytes = await pdfDoc.save();
    fs.writeFileSync(outputFilePath, markedBytes);
    console.log(`[ROUTE] PDF con marca de agua guardado: ${outputFilePath}`);

    // Insertar registro en BD
    await db.insertDownload({ token, user_name, pdf_file: outputFileName });

    const download_url = `${BASE_URL}/api/download/${token}`;

    return res.status(201).json({ token, download_url });
  } catch (err) {
    console.error('[ROUTE] Error en /generate-link:', err);
    return res.status(500).json({ error: 'Error interno al procesar el PDF' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/download/:token
// Entrega el PDF si el token es válido y no ha sido descargado aún
// ---------------------------------------------------------------------------
router.get('/download/:token', async (req, res) => {
  const { token } = req.params;

  console.log(`[ROUTE] Solicitud de descarga — token: ${token}`);

  try {
    const record = await db.findByToken(token);

    if (!record) {
      console.warn(`[ROUTE] Token no encontrado: ${token}`);
      return res.status(404).json({ error: 'Token inválido' });
    }

    if (record.accessed === 1) {
      console.warn(`[ROUTE] Token ya usado: ${token} (accedido el ${record.accessed_at})`);
      return res.status(403).json({
        error: 'Este documento ya fue descargado una vez y no puede volver a accederse',
      });
    }

    const filePath = path.join(UPLOADS_DIR, record.pdf_file);

    if (!fs.existsSync(filePath)) {
      console.error(`[ROUTE] Archivo físico no encontrado: ${filePath}`);
      return res.status(500).json({ error: 'El archivo PDF no se encuentra en el servidor' });
    }

    // Marcar como accedido ANTES de enviar el archivo para evitar doble descarga
    await db.markAsAccessed(token);

    console.log(`[ROUTE] Sirviendo PDF a "${record.user_name}" — archivo: ${record.pdf_file}`);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="documento_${record.user_name.replace(/\s+/g, '_')}.pdf"`
    );

    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);

    fileStream.on('error', (streamErr) => {
      console.error('[ROUTE] Error al leer el archivo:', streamErr);
    });
  } catch (err) {
    console.error('[ROUTE] Error en /download:', err);
    return res.status(500).json({ error: 'Error interno al procesar la descarga' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/access-logs
// Devuelve todos los registros de descarga ordenados por fecha descendente
// ---------------------------------------------------------------------------
router.get('/access-logs', async (req, res) => {
  console.log('[ROUTE] Solicitando logs de acceso');

  try {
    const logs = await db.getAllLogs();
    return res.json(logs);
  } catch (err) {
    console.error('[ROUTE] Error en /access-logs:', err);
    return res.status(500).json({ error: 'Error al obtener los registros' });
  }
});

module.exports = router;
