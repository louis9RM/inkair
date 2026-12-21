"""Verificación con Python (rol Solver): el agente traduce la pregunta a un cálculo, el cálculo se EJECUTA aquí y
se comprueba que su resultado coincide con UNA sola alternativa, la clave. Así nunca sale una fija sin respuesta."""
import ast
import json
import math
import subprocess
import sys

PERMITIDOS = {"math", "cmath", "fractions", "sympy", "decimal", "itertools"}
PROHIBIDOS = {"open", "exec", "eval", "compile", "__import__", "input", "globals", "locals", "vars", "getattr",
              "setattr", "delattr", "breakpoint", "help", "exit", "quit"}


def seguro(codigo: str) -> str | None:
    """None si el código solo calcula; si no, el motivo del rechazo."""
    try:
        arbol = ast.parse(codigo)
    except SyntaxError as e:
        return f"Sintaxis: {e}"
    for n in ast.walk(arbol):
        if isinstance(n, (ast.Import, ast.ImportFrom)):
            mods = [a.name.split(".")[0] for a in n.names] if isinstance(n, ast.Import) else [(n.module or "").split(".")[0]]
            if any(m not in PERMITIDOS for m in mods):
                return f"Importación no permitida: {mods}"
        if isinstance(n, ast.Name) and n.id in PROHIBIDOS:
            return f"Uso no permitido: {n.id}"
        if isinstance(n, ast.Attribute) and n.attr.startswith("__"):
            return "Atributos especiales no permitidos"
    return None


def ejecutar(codigo: str) -> dict:
    """Corre el código (proceso aparte, 15 s). Debe dejar `resultado` y `alternativas` = {'A': valor, ...}."""
    motivo = seguro(codigo)
    if motivo:
        return {"error": motivo}
    envoltura = codigo + "\nimport json as _j\nprint('@@' + _j.dumps({'resultado': complex(resultado).real if not isinstance(resultado, str) else resultado, 'alternativas': {k: (complex(v).real if not isinstance(v, str) else v) for k, v in alternativas.items()}}))"
    try:
        r = subprocess.run([sys.executable, "-I", "-c", envoltura], capture_output=True, text=True, timeout=15, env={})
    except subprocess.TimeoutExpired:
        return {"error": "El cálculo tardó demasiado"}
    linea = next((l for l in r.stdout.splitlines() if l.startswith("@@")), None)
    if not linea:
        return {"error": (r.stderr.strip().splitlines() or ["sin resultado"])[-1][:300]}
    return json.loads(linea[2:])


def coincidencias(res: dict, tolerancia: float = 0.01) -> list[str]:
    """Letras cuyas alternativas valen lo mismo que el resultado (1 % de tolerancia)."""
    x = res["resultado"]
    salida = []
    for letra, v in res["alternativas"].items():
        if isinstance(x, str) or isinstance(v, str):
            if str(v).strip().lower() == str(x).strip().lower():
                salida.append(letra)
        elif math.isclose(v, x, rel_tol=tolerancia, abs_tol=1e-9):
            salida.append(letra)
    return salida
