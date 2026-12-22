"""TikZ → SVG (para la tarjeta) y PNG (para que el agente revise la figura), con el TeX local.
Como en AutomaTikZ, si no compila se devuelve el error para que el agente corrija su código."""
import re
import subprocess
import tempfile
from pathlib import Path

PLANTILLA = r"""\documentclass[border=4pt]{standalone}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage{amsmath,amssymb}
\usepackage{tikz}
\usepackage{circuitikz}
\usepackage{pgfplots}
\pgfplotsset{compat=1.18}
\usetikzlibrary{angles,quotes,calc,arrows.meta,patterns,decorations.pathmorphing,decorations.markings,positioning,intersections,through}
\tikzset{every picture/.append style={line width=1.1pt, font=\large, line cap=round, line join=round}}
\begin{document}
%s
\end{document}
"""


def limpiar(codigo: str) -> str:
    codigo = re.sub(r"^```\w*|```$", "", codigo.strip(), flags=re.M).strip()
    m = re.search(r"\\begin\{(tikzpicture|circuitikz)\}.*\\end\{\1\}", codigo, re.S)
    return m.group(0) if m else codigo


def compilar(codigo: str) -> dict:
    """{'svg': str, 'png': bytes} si compila; {'error': str} si no."""
    codigo = limpiar(codigo)
    if re.search(r"\\(input|include|write|openout|immediate|read|catcode)\b", codigo):
        return {"error": "Comando no permitido en la figura."}
    with tempfile.TemporaryDirectory() as d:
        Path(d, "f.tex").write_text(PLANTILLA % codigo)
        try:
            r = subprocess.run(["pdflatex", "-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error", "f.tex"],
                               cwd=d, capture_output=True, text=True, timeout=25)
        except subprocess.TimeoutExpired:
            return {"error": "La figura tardó demasiado en compilar."}
        if r.returncode != 0 or not Path(d, "f.pdf").exists():
            lineas = [l for l in r.stdout.splitlines() if l.startswith("!") or l.startswith("l.")]
            return {"error": "\n".join(lineas[:6]) or "Error de compilación"}
        subprocess.run(["pdftocairo", "-svg", "f.pdf", "f.svg"], cwd=d, check=True, timeout=15)
        subprocess.run(["pdftocairo", "-png", "-r", "200", "-singlefile", "f.pdf", "f"], cwd=d, check=True, timeout=15)
        return {"svg": Path(d, "f.svg").read_text(), "png": Path(d, "f.png").read_bytes()}
