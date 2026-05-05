const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = process.env.DB_PATH || './downloads.db';

let db;

function initDatabase() {
  return new Promise((resolve, reject) => {
    db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        console.error('[DB] Error al abrir base de datos:', err.message);
        return reject(err);
      }
      console.log('[DB] Conectado a SQLite en', DB_PATH);
    });

    const createTableSQL = `
      CREATE TABLE IF NOT EXISTS downloads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token TEXT UNIQUE NOT NULL,
        user_name TEXT NOT NULL,
        pdf_file TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        accessed_at DATETIME,
        accessed INTEGER DEFAULT 0
      )
    `;

    db.run(createTableSQL, (err) => {
      if (err) {
        console.error('[DB] Error al crear tabla:', err.message);
        return reject(err);
      }
      console.log('[DB] Tabla "downloads" lista');
      resolve();
    });
  });
}

function insertDownload({ token, user_name, pdf_file }) {
  return new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO downloads (token, user_name, pdf_file)
      VALUES (?, ?, ?)
    `;
    db.run(sql, [token, user_name, pdf_file], function (err) {
      if (err) {
        console.error('[DB] Error al insertar registro:', err.message);
        return reject(err);
      }
      console.log(`[DB] Registro insertado — ID: ${this.lastID}, token: ${token}`);
      resolve(this.lastID);
    });
  });
}

function findByToken(token) {
  return new Promise((resolve, reject) => {
    const sql = `SELECT * FROM downloads WHERE token = ?`;
    db.get(sql, [token], (err, row) => {
      if (err) {
        console.error('[DB] Error al buscar token:', err.message);
        return reject(err);
      }
      resolve(row || null);
    });
  });
}

function markAsAccessed(token) {
  return new Promise((resolve, reject) => {
    const sql = `
      UPDATE downloads
      SET accessed = 1, accessed_at = datetime('now', 'localtime')
      WHERE token = ?
    `;
    db.run(sql, [token], function (err) {
      if (err) {
        console.error('[DB] Error al marcar como accedido:', err.message);
        return reject(err);
      }
      console.log(`[DB] Token marcado como accedido: ${token}`);
      resolve(this.changes);
    });
  });
}

function getAllLogs() {
  return new Promise((resolve, reject) => {
    const sql = `
      SELECT token, user_name, pdf_file, created_at, accessed_at, accessed
      FROM downloads
      ORDER BY created_at DESC
    `;
    db.all(sql, [], (err, rows) => {
      if (err) {
        console.error('[DB] Error al obtener logs:', err.message);
        return reject(err);
      }
      resolve(rows);
    });
  });
}

module.exports = {
  initDatabase,
  insertDownload,
  findByToken,
  markAsAccessed,
  getAllLogs,
};
