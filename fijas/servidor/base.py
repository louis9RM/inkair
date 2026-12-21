"""Base de datos local (SQLite): preguntas de exámenes con su vector, especialistas y fijas creadas."""
import json
import sqlite3

import numpy as np

import config

ESQUEMA = """
CREATE TABLE IF NOT EXISTS archivos (
  hash TEXT PRIMARY KEY, nombre TEXT, universidad TEXT, proceso TEXT, preguntas INTEGER, leido TEXT);
CREATE TABLE IF NOT EXISTS preguntas (
  id INTEGER PRIMARY KEY, universidad TEXT, proceso TEXT, archivo TEXT, numero INTEGER,
  curso TEXT, tema TEXT, subtema TEXT, enunciado TEXT, alternativas TEXT, clave TEXT,
  figura TEXT, dificultad TEXT, vector BLOB);
CREATE TABLE IF NOT EXISTS especialistas (
  universidad TEXT, curso TEXT, perfil TEXT, preguntas INTEGER, creado TEXT,
  PRIMARY KEY (universidad, curso));
CREATE TABLE IF NOT EXISTS fijas (
  id INTEGER PRIMARY KEY, creada TEXT, universidad TEXT, curso TEXT, tema TEXT,
  enunciado TEXT, alternativas TEXT, clave TEXT, tikz TEXT, svg TEXT, intentos INTEGER, segundos REAL);
"""


def conectar() -> sqlite3.Connection:
    config.DATOS.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(config.BASE, check_same_thread=False)
    c.row_factory = sqlite3.Row
    c.executescript(ESQUEMA)
    return c


def a_blob(v: np.ndarray) -> bytes:
    return np.asarray(v, dtype=np.float32).tobytes()


def de_blob(b: bytes) -> np.ndarray:
    return np.frombuffer(b, dtype=np.float32)


def preguntas(c, universidad: str, curso: str) -> list[dict]:
    filas = c.execute("SELECT * FROM preguntas WHERE universidad=? AND curso=? ORDER BY proceso, archivo, numero",
                      (universidad, curso)).fetchall()
    return [dict(f) | {"alternativas": json.loads(f["alternativas"])} for f in filas]


def parecidas(c, universidad: str, curso: str, consulta: np.ndarray, k: int = 4, tema: str | None = None) -> list[dict]:
    """Búsqueda vectorial: las k preguntas del curso más parecidas a la consulta (prioriza el tema)."""
    todas = preguntas(c, universidad, curso)
    if not todas:
        return []
    m = np.stack([de_blob(p["vector"]) for p in todas])
    s = m @ consulta
    if tema:
        s = s + np.array([0.5 if p["tema"] == tema else 0.0 for p in todas])
    return [todas[i] for i in np.argsort(-s)[:k]]
