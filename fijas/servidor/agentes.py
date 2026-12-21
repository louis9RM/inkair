"""Cadena de agentes que crea UNA fija nueva al momento de pedirla.

Flujo adaptado de EduAgentQG (Mind-Lab-ECNU, arXiv:2511.11635), sobre AutoGen como en el original:
  Orquestador → Redactor (especialista creado por el meta-agente, escribe 3 candidatas)
              → Revisor de lógica + Educador (en paralelo, puntúan y ordenan las 3)
              → se elige la mejor; si ninguna pasa, el Redactor reescribe con las observaciones.
Dificultad controlada con los rasgos de KAQG; figuras en TikZ corregidas con el error de compilación
(técnica de AutomaTikZ). El sistema NO muestra solución: el control es interno.
"""
import asyncio
import datetime
import json
import random
import re
import time
from concurrent.futures import ThreadPoolExecutor

from autogen_agentchat.agents import AssistantAgent
from autogen_agentchat.messages import MultiModalMessage, TextMessage
from autogen_core import Image as ImagenAG
from autogen_ext.models.openai import OpenAIChatCompletionClient
from pydantic import BaseModel

import base
import config
import verificador
import dificultad
import figuras
import gemini

_clientes: dict[str, OpenAIChatCompletionClient] = {}


def cliente(modelo: str = config.MODELO_AGENTES) -> OpenAIChatCompletionClient:
    """Gemini a través de su API compatible con OpenAI (así lo usa EduAgentQG)."""
    if config.PROVEEDOR == "local":        # Ollama expone la misma API compatible con OpenAI
        modelo = config.MODELO_LOCAL
    if modelo not in _clientes:
        local = config.PROVEEDOR == "local"
        _clientes[modelo] = OpenAIChatCompletionClient(
            model=modelo,
            base_url=f"{config.OLLAMA}/v1" if local else "https://generativelanguage.googleapis.com/v1beta/openai/",
            api_key="ollama" if local else gemini._leer_clave(),
            model_info={"vision": not local, "function_calling": True, "json_output": True,
                        "structured_output": True, "family": "unknown"},
            temperature=0.9,
            max_retries=0,
        )
    return _clientes[modelo]


# Salida estructurada (AutoGen output_content_type): el modelo está obligado a devolver JSON válido,
# así el LaTeX (\\frac, \\sqrt…) llega bien escapado.
class Alternativas(BaseModel):
    A: str
    B: str
    C: str
    D: str
    E: str


class Candidata(BaseModel):
    subtema: str
    enunciado: str
    alternativas: Alternativas
    clave: str
    tikz: str


class Redaccion(BaseModel):
    candidatas: list[Candidata]


class JuicioLogica(BaseModel):
    pasa: int
    respuesta: str
    observaciones: str


class RevisionLogica(BaseModel):
    candidatas: list[JuicioLogica]
    orden: list[int]


class JuicioEducador(BaseModel):
    pasa: int
    observaciones: str


class RevisionEducador(BaseModel):
    candidatas: list[JuicioEducador]
    orden: list[int]


class Tikz(BaseModel):
    tikz: str


class Calculo(BaseModel):
    tipo: str            # "calculo" si tiene respuesta numérica; "conceptual" si no (V/F, teoría)
    codigo: str          # Python que deja `resultado` y `alternativas`
    respuesta: str       # letra que el verificador cree correcta (para preguntas conceptuales)
    observaciones: str


def _json(texto: str) -> dict:
    texto = re.sub(r"^```(?:json)?|```$", "", texto.strip(), flags=re.M).strip()
    m = re.search(r"\{.*\}", texto, re.S)
    return json.loads(m.group(0) if m else texto)


_ESCAPES = {"\t": "\\t", "\x0c": "\\f", "\x08": "\\b", "\r": "\\r", "\x0b": "\\v", "\x07": "\\a"}
_N_LATEX = re.compile(r"\n(?=(eq|e|abla|ot|u|ewline|leq|geq|ormalsize|i)\b|eq|abla|ot\b|u\b)")


def _reparar(x):
    """El modelo a veces escribe \\text, \\frac… sin escapar en el JSON y llegan tabulaciones o saltos de página."""
    if isinstance(x, str):
        for k, v in _ESCAPES.items():
            x = x.replace(k, v)
        return _N_LATEX.sub(lambda m: "\\n", x)
    if isinstance(x, dict):
        return {k: _reparar(v) for k, v in x.items()}
    if isinstance(x, list):
        return [_reparar(v) for v in x]
    return x


def cadena() -> list[dict]:
    """Proveedores en orden, como en la plataforma: [{'nombre', 'base', 'clave', 'modelo'}]."""
    datos = json.loads(config.ARCHIVO_PROVEEDORES.read_text())
    lista = []
    for nombre in datos.get("orden", []):
        if nombre == "gemini":
            lista.append({"nombre": "gemini", "base": "https://generativelanguage.googleapis.com/v1beta/openai/",
                          "clave": gemini._leer_clave(), "modelo": config.MODELO_AGENTES})
        elif nombre == "local":
            lista.append({"nombre": "local", "base": f"{config.OLLAMA}/v1", "clave": "ollama", "modelo": config.MODELO_LOCAL})
        else:
            p = datos.get("proveedores", {}).get(nombre, {})
            if p.get("base") and p.get("clave") and p.get("modelo"):
                lista.append({"nombre": nombre, "base": p["base"], "clave": p["clave"], "modelo": p["modelo"]})
    return lista


_pausados: dict[str, float] = {}          # proveedor → hasta cuándo no se le pide (llegó a su límite)


def _cliente_de(p: dict) -> OpenAIChatCompletionClient:
    clave = f"{p['nombre']}|{p['modelo']}"
    if clave not in _clientes:
        _clientes[clave] = OpenAIChatCompletionClient(
            model=p["modelo"], base_url=p["base"], api_key=p["clave"], max_retries=0, temperature=0.9,
            model_info={"vision": p["nombre"] == "gemini", "function_calling": True, "json_output": True,
                        "structured_output": True, "family": "unknown"})
    return _clientes[clave]


async def _preguntar(nombre: str, sistema: str, mensaje, formato: type[BaseModel], pensar: bool = False) -> dict:
    if config.PROVEEDOR == "cadena":
        return await _preguntar_cadena(nombre, sistema, mensaje, formato)
    return await _preguntar_uno(nombre, sistema, mensaje, formato, pensar)


async def _preguntar_cadena(nombre: str, sistema: str, mensaje, formato: type[BaseModel]) -> dict:
    """Prueba cada proveedor en orden; el que llega a su límite (429) se pausa 10 minutos."""
    errores = []
    for p in cadena():
        if p["nombre"] == "groq" and nombre in config.ROLES_LIGEROS:
            p = p | {"nombre": "groq-ligero", "modelo": config.MODELO_LIGERO_GROQ}
        if _pausados.get(p["nombre"], 0) > time.time():
            continue
        m = mensaje
        if p["nombre"] != "gemini" and isinstance(m, list):          # solo Gemini recibe la imagen de la figura
            m = m[0].content[0] if isinstance(m[0], MultiModalMessage) else m
        extra = "\n/no_think" if p["nombre"] == "local" else ""
        agente = AssistantAgent(nombre, model_client=_cliente_de(p), system_message=sistema + extra,
                                output_content_type=formato)
        t0 = time.time()
        try:
            r = await agente.run(task=m)
            final = r.messages[-1].content
            datos = final.model_dump() if isinstance(final, BaseModel) else _json(re.sub(r"<think>.*?</think>", "", final, flags=re.S))
            print(f"  {nombre}: {p['nombre']} ({time.time() - t0:.1f} s)", flush=True)
            return _reparar(datos)
        except Exception as e:
            codigo = getattr(e, "status_code", None)
            espera = re.search(r"try again in ([\d.]+)s", str(e))
            if codigo in (400, 429) and not getattr(agente, "_reintentado", False) and (codigo == 400 or (espera and float(espera[1]) <= 60)):
                await asyncio.sleep(float(espera[1]) + 0.5 if espera else 0)      # límite por minuto: esperar (≤ 60 s) es más rápido que el modelo local
                try:
                    agente._reintentado = True
                    r = await agente.run(task=m)
                    final = r.messages[-1].content
                    datos = final.model_dump() if isinstance(final, BaseModel) else _json(final)
                    print(f"  {nombre}: {p['nombre']} (reintento, {time.time() - t0:.1f} s)", flush=True)
                    return _reparar(datos)
                except Exception as e2:
                    e, codigo = e2, getattr(e2, "status_code", None)
            print(f"  {nombre}: {p['nombre']} falló ({codigo or type(e).__name__}: {str(e)[:120]})", flush=True)
            if codigo == 429:
                _pausados[p["nombre"]] = time.time() + (60 if "per minute" in str(e) or "TPM" in str(e) else 900)
            if codigo == 404:
                _pausados[p["nombre"]] = time.time() + 86400          # modelo que ya no existe
            errores.append(f"{p['nombre']}: {codigo or type(e).__name__}")
    raise RuntimeError("Ningún proveedor respondió (" + "; ".join(errores) + ")")


async def _preguntar_uno(nombre: str, sistema: str, mensaje, formato: type[BaseModel], pensar: bool = False) -> dict:
    """Modelo principal; si está saturado o llegó a su límite (429/503), el de respaldo."""
    plan = [(config.MODELO_AGENTES, 0), (config.MODELO_AGENTES, 2), (config.MODELO_RESPALDO, 0), (config.MODELO_RESPALDO, 8)]
    if config.PROVEEDOR == "local":
        plan = [(config.MODELO_LOCAL, 0), (config.MODELO_LOCAL, 1)]
    for i, (modelo, espera) in enumerate(plan):
        await asyncio.sleep(espera)
        # qwen3: "/no_think" quita el razonamiento en voz alta (más rápido) donde no hace falta.
        extra = "" if pensar or config.PROVEEDOR != "local" else "\n/no_think"
        agente = AssistantAgent(nombre, model_client=cliente(modelo), system_message=sistema + extra,
                                output_content_type=formato)
        try:
            r = await agente.run(task=mensaje)
            final = r.messages[-1].content
            return final.model_dump() if isinstance(final, BaseModel) else _json(re.sub(r"<think>.*?</think>", "", final, flags=re.S))
        except Exception as e:
            limite = getattr(e, "status_code", None) == 429
            if i == len(plan) - 1:
                raise RuntimeError("Gemini llegó a su límite de uso; espera un minuto." if limite else str(e))


# ---------------------------------------------------------------- Orquestador

def elegir_tema(c, universidad: str, curso: str, perfil: dict) -> dict:
    """El tema fija: los que más salen pesan más; los usados en las últimas horas pesan menos (no repetir)."""
    desde = (datetime.datetime.now() - datetime.timedelta(hours=12)).isoformat()
    usados = [f["tema"] for f in c.execute("SELECT tema FROM fijas WHERE universidad=? AND curso=? AND creada>?",
                                           (universidad, curso, desde))]
    temas = perfil["temas"]
    pesos = [len(t["ids"]) * (0.25 ** usados.count(t["tema"])) for t in temas]
    return random.choices(temas, weights=pesos)[0]


# ---------------------------------------------------------------- Redactor

def _sistema_redactor(universidad: str, curso: str, perfil: dict) -> str:
    return f"""{perfil['instrucciones']}

Eres el especialista en {curso} del examen de admisión {universidad}. Creas preguntas tipo FIJA: preguntas NUEVAS
(nunca copias) con alta probabilidad de que venga algo similar en el próximo examen.
Estilo de este examen: {perfil['estilo']}
Datos típicos: {perfil['datos_tipicos']}
Figuras: {perfil['figuras']}
Alternativas: {perfil['alternativas']}
Reglas: {'; '.join(perfil['reglas'])}

Formato obligatorio:
- Español del Perú, redacción de examen, concisa. Matemática en LaTeX en línea entre $...$ (unidades con \\text{{}},
  química con \\mathrm{{}}). Nada de Markdown.
- Cinco alternativas A–E, una sola correcta. Las numéricas, en orden creciente.
- Si la pregunta necesita figura, "tikz" contiene SOLO un entorno tikzpicture (o circuitikz) que compile con
  pdflatex (bibliotecas disponibles: angles, quotes, calc, arrows.meta, patterns, decorations, positioning,
  intersections, through; pgfplots y circuitikz). Etiquetas iguales a las del enunciado; la figura no revela la
  respuesta ni datos que no estén en el enunciado; tamaño ~6 cm de ancho. Si no necesita figura, "tikz" = "".
Responde SOLO con JSON:
{{"candidatas": [{{"subtema": "...", "enunciado": "...", "alternativas": {{"A": "...", "B": "...", "C": "...",
"D": "...", "E": "..."}}, "clave": "A-E", "tikz": "..."}}]}}"""


def _ejemplos(lista: list[dict]) -> str:
    return "\n\n".join(
        f"[{p['proceso']} · {p['tema']} / {p['subtema']}]\n{p['enunciado']}\n"
        + " ".join(f"{k}) {v}" for k, v in p["alternativas"].items())
        + (f"\nFigura: {p['figura']}" if p["figura"] else "") for p in lista)


async def redactar(universidad, curso, perfil, tema, ejemplos, claves, rasgos, observaciones="") -> list[dict]:
    pedido = (f"Tema fija: {tema['tema']} (subtemas: {', '.join(tema['subtemas'])}). "
              f"Así lo pregunta {universidad}: {tema['como_lo_preguntan']}\n\n"
              f"Preguntas de exámenes anteriores (experiencia; NO las copies, cambia situación, datos y planteamiento):\n"
              f"{_ejemplos(ejemplos)}\n\n"
              f"Dificultad (rasgos):\n" + "\n".join(rasgos) + "\n\n"
              f"Crea {len(claves)} candidata(s) distinta(s). Claves asignadas: {', '.join(claves)} (en ese orden). "
              f"Antes de escribir las alternativas, RESUELVE la pregunta y asegúrate de que la alternativa de la clave sea "
              f"exactamente la respuesta y que ninguna otra lo sea.")
    if observaciones:
        pedido += f"\n\nLas candidatas anteriores no pasaron la revisión. Corrige esto:\n{observaciones}"
    r = await _preguntar("redactor", _sistema_redactor(universidad, curso, perfil), pedido, Redaccion)
    return r["candidatas"][:3]


async def corregir_figura(candidata: dict, error: str) -> str:
    r = await _preguntar("corrector_tikz", "Eres experto en TikZ. Corrige el código para que compile con pdflatex. "
                         'Responde SOLO con JSON: {"tikz": "..."}',
                         f"Enunciado: {candidata['enunciado']}\nCódigo:\n{candidata['tikz']}\nError:\n{error}", Tikz)
    return r["tikz"]


# ---------------------------------------------------------------- Revisores (como Solver y Educator de EduAgentQG)

SISTEMA_LOGICA = """Eres el revisor de lógica (rol Solver de EduAgentQG) de preguntas de admisión preuniversitaria.
Resuelve CADA candidata por tu cuenta (no lo muestres al alumno) y evalúa:
- completitud lógica: datos suficientes, sin ambigüedad ni varias respuestas;
- tu respuesta coincide con la clave y hay UNA sola alternativa correcta;
- claridad del enunciado; la figura (si hay imagen) coincide con el enunciado y no revela la respuesta.
pasa = 1 solo si todo lo anterior se cumple. Responde SOLO con JSON:
{"candidatas": [{"pasa": 0|1, "respuesta": "A-E", "observaciones": "..."}, ...], "orden": [índices de mejor a peor]}"""

SISTEMA_EDUCADOR = """Eres el educador (rol Educator de EduAgentQG), experto en el examen de admisión {u}.
Evalúa cada candidata de {curso}: ¿parece una pregunta de {u} (estilo, nivel, tipo de datos)?, ¿corresponde al
tema pedido?, ¿la dificultad es la buscada?, ¿es NUEVA y no una copia de los ejemplos?
pasa = 1 solo si cumple. Responde SOLO con JSON:
{{"candidatas": [{{"pasa": 0|1, "observaciones": "..."}}, ...], "orden": [índices de mejor a peor]}}"""


def _texto_candidatas(cands: list[dict]) -> str:
    return "\n\n".join(f"Candidata {i}:\n{c['enunciado']}\n" + " ".join(f"{k}) {v}" for k, v in c["alternativas"].items())
                       + f"\nClave: {c['clave']}" + ("\n(Figura adjunta)" if c.get("png") else "")
                       for i, c in enumerate(cands))


async def revisar(cands, universidad, curso, tema, rasgos, ejemplos):
    imagenes = [] if config.PROVEEDOR == "local" else [ImagenAG.from_base64(__import__("base64").b64encode(c["png"]).decode()) for c in cands if c.get("png")]
    texto = _texto_candidatas(cands)
    msg_logica = MultiModalMessage(content=[texto, *imagenes], source="orquestador") if imagenes else texto
    msg_edu = (f"Tema pedido: {tema['tema']}\nDificultad buscada:\n" + "\n".join(rasgos)
               + f"\n\nEjemplos anteriores (para verificar que no sea copia):\n{_ejemplos(ejemplos)}\n\n{texto}")
    logica, edu = await asyncio.gather(
        _preguntar("revisor_logica", SISTEMA_LOGICA, msg_logica if isinstance(msg_logica, str) else [msg_logica],
                   RevisionLogica, pensar=True),
        _preguntar("educador", SISTEMA_EDUCADOR.format(u=universidad, curso=curso), msg_edu, RevisionEducador))
    return logica, edu


SISTEMA_VERIFICADOR = """Eres el verificador (rol Solver de EduAgentQG). Resuelve la pregunta y demuéstralo con Python.
Si la respuesta es numérica: tipo = "calculo" y en "codigo" escribe Python (solo math, fractions o sympy) que
  1) calcule la respuesta a partir de los datos del enunciado y la guarde en la variable `resultado` (número), y
  2) guarde en `alternativas` un diccionario con el valor numérico de CADA alternativa,
     p. ej. {"A": 12*math.sqrt(3), "B": 47, ...} (sin unidades).
Si la pregunta es conceptual (V/F, teoría, nombres): tipo = "conceptual", codigo = "" y en "respuesta" la letra
correcta según tu razonamiento. En "observaciones", cualquier dato faltante, ambigüedad o error del enunciado."""


async def verificar(cand: dict) -> dict:
    """{'ok': bool, 'motivo': str}. Para cálculos, el resultado lo da Python, no el modelo."""
    pregunta = (f"{cand['enunciado']}\n" + " ".join(f"{k}) {v}" for k, v in cand["alternativas"].items()))
    r = await _preguntar("verificador", SISTEMA_VERIFICADOR, pregunta, Calculo, pensar=True)
    if r["tipo"] == "calculo" and r["codigo"].strip():
        res = await asyncio.to_thread(verificador.ejecutar, r["codigo"])
        if "error" in res:
            return {"ok": False, "motivo": f"El cálculo de verificación falló: {res['error']}"}
        letras = verificador.coincidencias(res)
        if letras == [cand["clave"]]:
            return {"ok": True, "motivo": ""}
        if not letras:
            return {"ok": False, "motivo": f"La respuesta correcta ({res['resultado']:.4g}) no está entre las alternativas."
                    if not isinstance(res["resultado"], str) else "La respuesta no está entre las alternativas."}
        return {"ok": False, "motivo": f"La respuesta correcta es {', '.join(letras)}, no {cand['clave']}"
                + (" (más de una alternativa correcta)" if len(letras) > 1 else "") + "."}
    if r["respuesta"].strip().upper()[:1] == cand["clave"]:
        return {"ok": True, "motivo": ""}
    return {"ok": False, "motivo": f"Según el verificador la correcta es {r['respuesta']}, no {cand['clave']}. {r['observaciones']}"}


# ---------------------------------------------------------------- Fija completa

def _figuras(cands: list[dict]) -> None:
    with ThreadPoolExecutor(3) as ex:
        for c, r in zip(cands, ex.map(lambda c: figuras.compilar(c["tikz"]) if c.get("tikz") else {}, cands)):
            c.update(r)


async def _crear(universidad: str, curso: str) -> dict:
    c = base.conectar()
    fila = c.execute("SELECT perfil FROM especialistas WHERE universidad=? AND curso=?", (universidad, curso)).fetchone()
    if not fila:
        raise LookupError(f"Aún no hay exámenes de {curso} de {universidad}.")
    perfil = json.loads(fila["perfil"])
    tema = elegir_tema(c, universidad, curso, perfil)
    consulta = gemini.vectores([f"{curso} · {tema['tema']} · {', '.join(tema['subtemas'])}"], "RETRIEVAL_QUERY")[0]
    ejemplos = base.parecidas(c, universidad, curso, consulta, k=3, tema=tema["tema"])
    nivel = max(["baja", "media", "alta"], key=lambda n: sum(e["dificultad"] == n for e in ejemplos))
    rasgos = dificultad.combinacion(nivel)

    observaciones, inicio = "", time.time()
    for ronda in range(3):
        claves = random.sample("ABCDE", config.CANDIDATAS)       # clave al azar, como KAQG baraja opciones
        cands = await redactar(universidad, curso, perfil, tema, ejemplos, claves, rasgos, observaciones)
        await asyncio.to_thread(_figuras, cands)
        for cand in cands:                                       # AutomaTikZ: corregir con el error de compilación
            if cand.get("error"):
                cand["tikz"] = await corregir_figura(cand, cand["error"])
                cand.update(await asyncio.to_thread(figuras.compilar, cand["tikz"]))
        validas = [x for x in cands if not x.get("error")]
        if not validas:
            observaciones = "La figura no compiló; usa TikZ más simple."
            continue
        juicios = await asyncio.gather(*(verificar(x) for x in validas))
        elegida = next((x for x, j in zip(validas, juicios) if j["ok"]), None)
        print(f"  ronda {ronda + 1}: " + " | ".join(j["motivo"] or "OK" for j in juicios), flush=True)
        if elegida:
            break
        observaciones = "\n".join(f"- {j['motivo']}" for j in juicios)
    else:
        raise RuntimeError("No se logró una fija con respuesta verificada; vuelve a pedirla.")

    segundos = round(time.time() - inicio, 1)
    c.execute("INSERT INTO fijas (creada, universidad, curso, tema, enunciado, alternativas, clave, tikz, svg, intentos,"
              " segundos) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
              (datetime.datetime.now().isoformat(timespec="seconds"), universidad, curso, tema["tema"],
               elegida["enunciado"], json.dumps(elegida["alternativas"], ensure_ascii=False), elegida["clave"],
               elegida.get("tikz", ""), elegida.get("svg", ""), ronda + 1, segundos))
    c.commit()
    return {"universidad": universidad, "curso": curso, "tema": tema["tema"], "enunciado": elegida["enunciado"],
            "alternativas": elegida["alternativas"], "figura": elegida.get("svg", ""), "segundos": segundos}


def crear_fija(universidad: str, curso: str) -> dict:
    _clientes.clear()          # cada pedido corre en su propio bucle de eventos: conexiones nuevas
    return asyncio.run(_crear(universidad, curso))
