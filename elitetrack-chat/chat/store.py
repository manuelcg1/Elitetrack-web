"""Estado propio del bot en SQLite: vínculos, códigos, mensajes ya vistos y registro de consultas.

No toca la base de Traccar ni la de Gestión.
"""
import hashlib
import secrets
import sqlite3
import time

ESQUEMA = """
CREATE TABLE IF NOT EXISTS vinculo (
  bsuid TEXT PRIMARY KEY, user_id INTEGER NOT NULL, telefono TEXT, origen TEXT NOT NULL, creado REAL NOT NULL);
CREATE TABLE IF NOT EXISTS codigo (
  hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, vence REAL NOT NULL);
CREATE TABLE IF NOT EXISTS mensaje (id TEXT PRIMARY KEY, visto REAL NOT NULL);
CREATE TABLE IF NOT EXISTS espera (remitente TEXT PRIMARY KEY, accion TEXT NOT NULL, vence REAL NOT NULL);
CREATE TABLE IF NOT EXISTS evento (
  id INTEGER PRIMARY KEY, ts REAL NOT NULL, tipo TEXT NOT NULL, remitente TEXT, user_id INTEGER, detalle TEXT);
CREATE INDEX IF NOT EXISTS evento_tipo ON evento (tipo, ts);
"""


# Plazo publicado en la política de privacidad: si se cambia uno, cambiar el otro.
CONSERVAR_DIAS = 365


class Store:
    def __init__(self, ruta):
        self.db = sqlite3.connect(ruta, isolation_level=None, check_same_thread=False)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA secure_delete=ON")
        self.db.executescript(ESQUEMA)
        self.depurado = 0

    def depurar(self):
        """Una vez al día borra las consultas que superan el plazo."""
        if time.time() - self.depurado > 86400:
            self.depurado = time.time()
            self.db.execute("DELETE FROM evento WHERE ts < ?", (time.time() - CONSERVAR_DIAS * 86400,))

    # Meta reintenta los webhooks: cada mensaje se atiende una sola vez.
    def es_nuevo(self, mensaje_id):
        self.depurar()
        self.db.execute("DELETE FROM mensaje WHERE visto < ?", (time.time() - 8 * 86400,))
        return self.db.execute(
            "INSERT OR IGNORE INTO mensaje VALUES (?, ?)", (mensaje_id, time.time())).rowcount == 1

    def crear_codigo(self, user_id, minutos=10):
        codigo = f"{secrets.randbelow(10**8):08d}"
        self.db.execute("DELETE FROM codigo WHERE user_id = ? OR vence < ?", (user_id, time.time()))
        self.db.execute("INSERT OR REPLACE INTO codigo VALUES (?, ?, ?)",
                        (_hash(codigo), user_id, time.time() + minutos * 60))
        return codigo

    def usar_codigo(self, codigo):
        fila = self.db.execute("SELECT user_id, vence FROM codigo WHERE hash = ?", (_hash(codigo),)).fetchone()
        if not fila:
            return None
        borrado = self.db.execute("DELETE FROM codigo WHERE hash = ?", (_hash(codigo),)).rowcount
        return fila[0] if borrado and fila[1] > time.time() else None

    def vincular(self, remitente, user_id, telefono, origen):
        self.db.execute("INSERT OR REPLACE INTO vinculo VALUES (?, ?, ?, ?, ?)",
                        (remitente, user_id, telefono, origen, time.time()))

    def vinculo(self, remitente):
        fila = self.db.execute(
            "SELECT user_id, telefono, origen FROM vinculo WHERE bsuid = ?", (remitente,)).fetchone()
        return dict(zip(("user_id", "telefono", "origen"), fila)) if fila else None

    def desvincular(self, remitente):
        self.db.execute("DELETE FROM vinculo WHERE bsuid = ?", (remitente,))

    def esperar(self, remitente, accion, minutos=30):
        self.db.execute("INSERT OR REPLACE INTO espera VALUES (?, ?, ?)",
                        (remitente, accion, time.time() + minutos * 60))

    def tomar_espera(self, remitente):
        fila = self.db.execute("SELECT accion, vence FROM espera WHERE remitente = ?", (remitente,)).fetchone()
        self.db.execute("DELETE FROM espera WHERE remitente = ?", (remitente,))
        return fila[0] if fila and fila[1] > time.time() else None

    def registrar(self, tipo, remitente=None, user_id=None, detalle=None):
        self.db.execute("INSERT INTO evento (ts, tipo, remitente, user_id, detalle) VALUES (?, ?, ?, ?, ?)",
                        (time.time(), tipo, remitente, user_id, detalle))

    def contar(self, tipo, desde, remitente=None, user_id=None):
        sql, args = "SELECT count(*) FROM evento WHERE tipo = ? AND ts >= ?", [tipo, desde]
        if remitente is not None:
            sql, args = sql + " AND remitente = ?", args + [remitente]
        if user_id is not None:
            sql, args = sql + " AND user_id = ?", args + [user_id]
        return self.db.execute(sql, args).fetchone()[0]


def _hash(codigo):
    return hashlib.sha256(codigo.encode()).hexdigest()
