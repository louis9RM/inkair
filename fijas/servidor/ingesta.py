"""Lectura de exámenes: separa las preguntas de los cursos de ciencias y las guarda con su vector.

Uso:  python3 ingesta.py            (procesa los PDF nuevos de fijas/examenes/<UNIVERSIDAD>/)
"""
import datetime
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import base
import config
import gemini

ENCABEZADOS = ["ARITMÉTICA", "ÁLGEBRA", "GEOMETRÍA", "TRIGONOMETRÍA", "FÍSICA", "QUÍMICA", "LENGUAJE", "LITERATURA",
               "BIOLOGÍA", "HABILIDAD LÓGICO-MATEMÁTICA", "HABILIDAD VERBAL", "PSICOLOGÍA", "EDUCACIÓN CÍVICA",
               "HISTORIA", "HISTORIA DEL PERÚ", "HISTORIA UNIVERSAL", "GEOGRAFÍA", "FILOSOFÍA", "ECONOMÍA",
               "MATEMÁTICA", "MATEMÁTICAS", "INGLÉS"]
CIENCIAS = {"ARITMÉTICA", "ÁLGEBRA", "GEOMETRÍA", "TRIGONOMETRÍA", "FÍSICA", "QUÍMICA", "MATEMÁTICA", "MATEMÁTICAS"}
_ENC = re.compile(r"^\s*(" + "|".join(map(re.escape, ENCABEZADOS)) + r")\s*$", re.M)

ESQUEMA = {
    "type": "OBJECT",
    "properties": {
        "proceso": {"type": "STRING", "description": "Proceso de admisión, p. ej. 2027-I"},
        "preguntas": {"type": "ARRAY", "items": {
            "type": "OBJECT",
            "properties": {
                "numero": {"type": "INTEGER"},
                "curso": {"type": "STRING", "enum": config.CURSOS},
                "tema": {"type": "STRING"},
                "subtema": {"type": "STRING"},
                "enunciado": {"type": "STRING"},
                "alternativas": {"type": "OBJECT", "properties": {k: {"type": "STRING"} for k in "ABCDE"},
                                 "required": list("ABCDE")},
                "clave": {"type": "STRING", "enum": list("ABCDE")},
                "figura": {"type": "STRING", "description": "Descripción precisa de la figura o gráfico; vacío si no tiene"},
                "dificultad": {"type": "STRING", "enum": ["baja", "media", "alta"]},
            },
            "required": ["numero", "curso", "tema", "subtema", "enunciado", "alternativas", "clave", "figura", "dificultad"],
        }},
    },
    "required": ["proceso", "preguntas"],
}

INSTRUCCION = """Eres un lector experto de exámenes de admisión universitaria del Perú.
Te doy páginas de un solucionario. Extrae SOLO las preguntas de: Aritmética, Álgebra, Geometría, Trigonometría,
Física y Química (ignora cualquier otro curso y las preguntas de Habilidad Lógico-Matemática).
Para cada pregunta:
- enunciado: copia el enunciado completo y fiel, en español, con la matemática en LaTeX en línea entre $...$
  (unidades con \\text{}, fórmulas químicas con \\mathrm{}). No incluyas la resolución.
- alternativas A a E tal como aparecen (LaTeX entre $...$ si tienen matemática).
- clave: la alternativa correcta según la resolución del solucionario.
- tema y subtema: nombres cortos y estándar del curso en el Perú (p. ej. Geometría → "Circunferencia" →
  "Ángulos en la circunferencia"; Física → "Dinámica" → "Segunda ley de Newton").
- figura: si la pregunta trae figura o gráfico, descríbelo con precisión (elementos, letras, medidas, ángulos);
  si no, cadena vacía.
- dificultad según el nivel típico de admisión.
- proceso: el que diga el encabezado (p. ej. "2027-I")."""


def paginas_de_ciencias(ruta: Path) -> list[int]:
    """Páginas de los cursos de ciencias, según los títulos de sección del solucionario."""
    n = int(re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", ruta], capture_output=True, text=True).stdout)[1])
    actual, elegidas = None, []
    for p in range(1, n + 1):
        texto = subprocess.run(["pdftotext", "-f", str(p), "-l", str(p), ruta, "-"], capture_output=True, text=True).stdout
        encontrados = _ENC.findall(texto)
        en_ciencias = actual in CIENCIAS or any(e in CIENCIAS for e in encontrados)
        if encontrados:
            actual = encontrados[-1]
        if en_ciencias:
            elegidas.append(p)
    return elegidas


def bloques(paginas: list[int], maximo: int = 4) -> list[list[int]]:
    """Agrupa páginas seguidas en bloques pequeños (una pregunta puede pasar a la página siguiente)."""
    grupos, g = [], []
    for p in paginas:
        if g and (p != g[-1] + 1 or len(g) >= maximo):
            grupos.append(g)
            g = [g[-1]] if p == g[-1] + 1 else []
        g.append(p)
    if g:
        grupos.append(g)
    return grupos


def sub_pdf(ruta: Path, paginas: list[int]) -> bytes:
    with tempfile.TemporaryDirectory() as d:
        partes = []
        for p in paginas:
            salida = f"{d}/p{p}.pdf"
            subprocess.run(["pdfseparate", "-f", str(p), "-l", str(p), ruta, salida], check=True)
            partes.append(salida)
        subprocess.run(["pdfunite", *partes, f"{d}/todo.pdf"], check=True)
        return Path(f"{d}/todo.pdf").read_bytes()


def texto_para_vector(p: dict) -> str:
    alt = " ".join(f"{k}) {v}" for k, v in p["alternativas"].items())
    return f"{p['curso']} · {p['tema']} · {p['subtema']}\n{p['enunciado']}\n{alt}\nFigura: {p['figura']}"


def leer_examen(c, ruta: Path, universidad: str) -> int:
    datos = ruta.read_bytes()
    h = hashlib.sha256(datos).hexdigest()
    if c.execute("SELECT 1 FROM archivos WHERE hash=?", (h,)).fetchone():
        return 0
    paginas = paginas_de_ciencias(ruta)
    print(f"  {ruta.name}: {len(paginas)} páginas de ciencias", flush=True)
    vistas, proceso = {}, ""
    for g in bloques(paginas):
        if config.PROVEEDOR == "local":
            texto = subprocess.run(["pdftotext", "-f", str(g[0]), "-l", str(g[-1]), ruta, "-"],
                                   capture_output=True, text=True).stdout
            r = gemini.generar_json([f"Texto de las páginas (extraído del PDF):\n{texto}\n\nExtrae las preguntas."],
                                    ESQUEMA, sistema=INSTRUCCION, temperatura=0.1)
        else:
            r = gemini.generar_json([gemini.pdf(sub_pdf(ruta, g)), "Extrae las preguntas."], ESQUEMA,
                                    sistema=INSTRUCCION, modelo=config.MODELO_LECTURA, temperatura=0.1, espera=300)
        proceso = proceso or r.get("proceso", "")
        for p in r["preguntas"]:
            # Una pregunta que cruza dos bloques llega dos veces: se queda la versión más completa.
            if p["numero"] not in vistas or len(p["enunciado"]) > len(vistas[p["numero"]]["enunciado"]):
                vistas[p["numero"]] = p
        print(f"    páginas {g[0]}–{g[-1]}: {len(r['preguntas'])} preguntas", flush=True)
    lista = sorted(vistas.values(), key=lambda p: p["numero"])
    if lista:
        v = gemini.vectores([texto_para_vector(p) for p in lista])
        for p, vec in zip(lista, v):
            c.execute("INSERT INTO preguntas (universidad, proceso, archivo, numero, curso, tema, subtema, enunciado,"
                      " alternativas, clave, figura, dificultad, vector) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                      (universidad, proceso, ruta.name, p["numero"], p["curso"], p["tema"], p["subtema"],
                       p["enunciado"], json.dumps(p["alternativas"], ensure_ascii=False), p["clave"], p["figura"],
                       p["dificultad"], base.a_blob(vec)))
    c.execute("INSERT INTO archivos VALUES (?,?,?,?,?,?)",
              (h, ruta.name, universidad, proceso, len(lista), datetime.datetime.now().isoformat(timespec="seconds")))
    c.commit()
    return len(lista)


def leer_todo() -> dict[str, int]:
    """Procesa los exámenes nuevos. Devuelve cuántas preguntas nuevas hubo por universidad."""
    c = base.conectar()
    nuevas = {}
    for carpeta in sorted(p for p in config.EXAMENES.iterdir() if p.is_dir()):
        u = carpeta.name.upper()
        for ruta in sorted(carpeta.rglob("*.pdf")):
            n = leer_examen(c, ruta, u)
            if n:
                nuevas[u] = nuevas.get(u, 0) + n
    return nuevas


if __name__ == "__main__":
    nuevas = leer_todo()
    print("Preguntas nuevas:", nuevas or "ninguna")
    if nuevas:
        import meta_agente
        for u in nuevas:
            meta_agente.crear_especialistas(u)
    sys.exit(0)
