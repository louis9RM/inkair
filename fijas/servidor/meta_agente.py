"""Meta-agente: estudia las preguntas de un curso y CREA al agente especialista de ese curso y universidad.

El especialista queda guardado como un perfil (sus instrucciones, temas, estilo y reglas). Se vuelve a crear
cada vez que llegan exámenes nuevos, así que "aprende" de cada proceso que se agrega.
"""
import datetime
import json

import base
import config
import gemini

ESQUEMA = {
    "type": "OBJECT",
    "properties": {
        "temas": {"type": "ARRAY", "items": {
            "type": "OBJECT",
            "properties": {
                "tema": {"type": "STRING"},
                "subtemas": {"type": "ARRAY", "items": {"type": "STRING"}},
                "ids": {"type": "ARRAY", "items": {"type": "INTEGER"}, "description": "ids de las preguntas de este tema"},
                "como_lo_preguntan": {"type": "STRING"},
            },
            "required": ["tema", "subtemas", "ids", "como_lo_preguntan"],
        }},
        "estilo": {"type": "STRING"},
        "datos_tipicos": {"type": "STRING"},
        "figuras": {"type": "STRING"},
        "alternativas": {"type": "STRING"},
        "reglas": {"type": "ARRAY", "items": {"type": "STRING"}},
        "instrucciones": {"type": "STRING", "description": "Instrucciones completas, en segunda persona, para el agente especialista"},
    },
    "required": ["temas", "estilo", "datos_tipicos", "figuras", "alternativas", "reglas", "instrucciones"],
}

SISTEMA = """Eres un meta-agente: diseñas agentes especialistas que crean preguntas tipo "fija" para el examen de
admisión de una universidad peruana. Una fija es una pregunta NUEVA, con alta probabilidad de que venga algo
similar en el próximo examen.
Estudia todas las preguntas pasadas del curso que te doy y escribe el perfil del especialista:
- temas: agrupa las preguntas en temas estándar del curso (nombres cortos), con sus subtemas y los ids de las
  preguntas que pertenecen a cada uno (cada id en un solo tema) y cómo los pregunta esta universidad.
- estilo de redacción, tipo y tamaño de los datos, cómo usa las figuras y cómo arma las alternativas
  (distractores típicos).
- reglas concretas para que una pregunta nueva parezca salida de ESTE examen.
- instrucciones: el texto completo que guiará al especialista (rol, estilo, nivel, reglas), en español."""


def crear_especialista(c, universidad: str, curso: str) -> dict | None:
    lista = base.preguntas(c, universidad, curso)
    if not lista:
        return None
    resumen = [{"id": p["id"], "proceso": p["proceso"], "tema": p["tema"], "subtema": p["subtema"],
                "dificultad": p["dificultad"], "enunciado": p["enunciado"], "alternativas": p["alternativas"],
                "clave": p["clave"], "figura": p["figura"]} for p in lista]
    perfil = gemini.generar_json(
        [f"Universidad: {universidad} ({config.UNIVERSIDADES.get(universidad, {}).get('nombre', '')})\nCurso: {curso}\n"
         f"Preguntas de exámenes anteriores ({len(lista)}):\n{json.dumps(resumen, ensure_ascii=False)}"],
        ESQUEMA, sistema=SISTEMA, temperatura=0.3, espera=300)
    # Los temas del especialista pasan a ser los temas oficiales de cada pregunta (para la estadística).
    validos = {p["id"] for p in lista}
    for t in perfil["temas"]:
        t["ids"] = [i for i in t["ids"] if i in validos]
        for i in t["ids"]:
            c.execute("UPDATE preguntas SET tema=? WHERE id=?", (t["tema"], i))
    perfil["temas"] = [t for t in perfil["temas"] if t["ids"]]
    c.execute("INSERT OR REPLACE INTO especialistas VALUES (?,?,?,?,?)",
              (universidad, curso, json.dumps(perfil, ensure_ascii=False), len(lista),
               datetime.datetime.now().isoformat(timespec="seconds")))
    c.commit()
    return perfil


def crear_especialistas(universidad: str) -> None:
    c = base.conectar()
    for curso in config.CURSOS:
        perfil = crear_especialista(c, universidad, curso)
        if perfil:
            print(f"  Especialista {universidad} · {curso}: {', '.join(t['tema'] for t in perfil['temas'])}", flush=True)


if __name__ == "__main__":
    import sys
    for u in sys.argv[1:] or ["UNMSM"]:
        crear_especialistas(u.upper())
