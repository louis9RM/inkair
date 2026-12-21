"""Servidor de fijas: Inkair (en esta PC o en la laptop por Tailscale) pide una fija y se crea en el momento.

Uso:  ../.venv/bin/python app.py
"""
import ipaddress
import json
import unicodedata

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import agentes
import base
import config

app = FastAPI(title="Fijas Inkair")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

_PERMITIDAS = [ipaddress.ip_network("127.0.0.0/8"), ipaddress.ip_network("100.64.0.0/10")]  # esta PC y Tailscale


@app.middleware("http")
async def solo_local_y_tailscale(request: Request, siguiente):
    ip = ipaddress.ip_address(request.client.host if request.client else "0.0.0.0")
    if not any(ip in red for red in _PERMITIDAS):
        return JSONResponse({"detail": "Solo desde esta PC o por Tailscale."}, status_code=403)
    return await siguiente(request)


def _normal(t: str) -> str:
    t = unicodedata.normalize("NFD", t.lower())
    return " ".join("".join(ch for ch in t if unicodedata.category(ch) != "Mn").split())


def interpretar(consulta: str) -> tuple[str | None, str | None]:
    """'unmsm geo', 'San Marcos geometría', 'fija de trigo sanmarcos' → ('UNMSM', 'Geometría')."""
    t = f" {_normal(consulta)} "
    uni = next((s for s, d in config.UNIVERSIDADES.items()
                for a in sorted(d["alias"], key=len, reverse=True) if f" {a} " in t), None)
    curso = next((cur for cur, alias in config.ALIAS_CURSOS.items() for a in alias if f" {a} " in t), None)
    return uni, curso


class Pedido(BaseModel):
    consulta: str


@app.get("/salud")
def salud():
    c = base.conectar()
    cursos = {}
    for f in c.execute("SELECT universidad, curso, preguntas FROM especialistas"):
        cursos.setdefault(f["universidad"], {})[f["curso"]] = f["preguntas"]
    return {"ok": True, "especialistas": cursos}


@app.post("/fija")
def fija(p: Pedido):
    uni, curso = interpretar(p.consulta)
    if not uni:
        raise HTTPException(400, "No reconocí la universidad. Ejemplo: «unmsm geo».")
    if not curso:
        raise HTTPException(400, "Solo Física, Química y Matemáticas (aritmética, álgebra, geometría, trigonometría).")
    try:
        return agentes.crear_fija(uni, curso)
    except LookupError as e:
        raise HTTPException(404, str(e))
    except Exception as e:
        raise HTTPException(503, f"No se pudo crear la fija: {e}")


@app.get("/historial")
def historial(fecha: str | None = None):
    """Fijas creadas en un día (para elegir las de YouTube). fecha = AAAA-MM-DD; por defecto hoy."""
    import datetime
    dia = fecha or datetime.date.today().isoformat()
    c = base.conectar()
    filas = c.execute("SELECT creada, universidad, curso, tema, enunciado, alternativas, clave FROM fijas "
                      "WHERE creada LIKE ? ORDER BY id", (dia + "%",)).fetchall()
    return [dict(f) | {"alternativas": json.loads(f["alternativas"])} for f in filas]


if __name__ == "__main__":
    import subprocess
    # Responde solo a esta PC y a Tailscale (la laptop); la red local recibe 403.
    ip = subprocess.run(["tailscale", "ip", "-4"], capture_output=True, text=True).stdout.strip() or "127.0.0.1"
    print(f"Fijas en http://localhost:{config.PUERTO} y http://{ip}:{config.PUERTO}")
    uvicorn.run(app, host="0.0.0.0" if ip != "127.0.0.1" else "127.0.0.1", port=config.PUERTO)
