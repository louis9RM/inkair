"""Cliente mínimo de la API de Gemini (REST), con reintentos y modelo de respaldo."""
import base64
import json
import time
import urllib.error
import urllib.request

import numpy as np

import config

_URL = "https://generativelanguage.googleapis.com/v1beta/models/{modelo}:{accion}"
_clave = None


def _leer_clave() -> str:
    global _clave
    if _clave is None:
        _clave = config.ARCHIVO_CLAVE.read_text().strip()
    return _clave


def _post(modelo: str, accion: str, cuerpo: dict, espera: int = 120) -> dict:
    req = urllib.request.Request(
        _URL.format(modelo=modelo, accion=accion),
        data=json.dumps(cuerpo).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": _leer_clave()},
    )
    with urllib.request.urlopen(req, timeout=espera) as r:
        return json.load(r)


def pdf(datos: bytes) -> dict:
    return {"inline_data": {"mime_type": "application/pdf", "data": base64.b64encode(datos).decode()}}


def png(datos: bytes) -> dict:
    return {"inline_data": {"mime_type": "image/png", "data": base64.b64encode(datos).decode()}}


def _a_json_schema(e):
    """Esquema estilo Gemini (tipos en mayúsculas) → JSON Schema estándar (Ollama)."""
    if isinstance(e, dict):
        return {k: (v.lower() if k == "type" and isinstance(v, str) else _a_json_schema(v)) for k, v in e.items()}
    if isinstance(e, list):
        return [_a_json_schema(x) for x in e]
    return e


def _ollama(ruta: str, cuerpo: dict, espera: int = 1500) -> dict:
    req = urllib.request.Request(config.OLLAMA + ruta, data=json.dumps(cuerpo).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=espera) as r:
        return json.load(r)


def generar_json_local(texto: str, esquema: dict, sistema: str = "", temperatura: float = 0.7, pensar: bool = False):
    mensajes = ([{"role": "system", "content": sistema}] if sistema else []) + [{"role": "user", "content": texto}]
    r = _ollama("/api/chat", {"model": config.MODELO_LOCAL, "messages": mensajes, "stream": False, "think": pensar,
                              "format": _a_json_schema(esquema),
                              "options": {"temperature": temperatura}})
    return json.loads(r["message"]["content"])


def generar_json(partes: list, esquema: dict, sistema: str = "", modelo: str = config.MODELO_AGENTES,
                 temperatura: float = 0.7, espera: int = 120):
    """Pide una respuesta JSON que cumple `esquema`. Reintenta y luego usa el modelo de respaldo."""
    if config.PROVEEDOR == "local":
        texto = "\n".join(p for p in partes if isinstance(p, str))
        return generar_json_local(texto, esquema, sistema, temperatura)
    cuerpo = {
        "contents": [{"role": "user", "parts": [p if isinstance(p, dict) else {"text": p} for p in partes]}],
        "generationConfig": {"responseMimeType": "application/json", "responseSchema": esquema,
                             "temperature": temperatura},
    }
    if sistema:
        cuerpo["systemInstruction"] = {"parts": [{"text": sistema}]}
    ultimo = None
    for intento, m in enumerate([modelo, modelo, config.MODELO_RESPALDO, config.MODELO_RESPALDO, modelo]):
        try:
            r = _post(m, "generateContent", cuerpo, espera)
            texto = "".join(p.get("text", "") for p in r["candidates"][0]["content"]["parts"])
            return json.loads(texto)
        except (urllib.error.HTTPError, urllib.error.URLError, KeyError, json.JSONDecodeError, TimeoutError) as e:
            ultimo = e
            if isinstance(e, urllib.error.HTTPError) and e.code in (400, 401, 403):
                raise
            time.sleep(4 * (intento + 1))
    raise RuntimeError(f"Gemini no respondió: {ultimo}")


def vectores(textos: list[str], tarea: str = "RETRIEVAL_DOCUMENT") -> np.ndarray:
    """Vectores normalizados (float32) para la búsqueda por similitud."""
    if config.PROVEEDOR in ("local", "cadena"):       # los vectores guardados son de bge-m3 (local)
        r = _ollama("/api/embed", {"model": config.VECTORES_LOCAL, "input": [t[:8000] for t in textos]})
        v = np.array(r["embeddings"], dtype=np.float32)
        return v / np.linalg.norm(v, axis=1, keepdims=True)
    salida = []
    for i in range(0, len(textos), 90):
        cuerpo = {"requests": [{"model": f"models/{config.MODELO_VECTORES}", "taskType": tarea,
                                "content": {"parts": [{"text": t[:8000]}]}} for t in textos[i:i + 90]]}
        r = _post(config.MODELO_VECTORES, "batchEmbedContents", cuerpo)
        salida += [e["values"] for e in r["embeddings"]]
    v = np.array(salida, dtype=np.float32)
    return v / np.linalg.norm(v, axis=1, keepdims=True)
