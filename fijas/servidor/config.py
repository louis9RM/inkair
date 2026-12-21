"""Configuración del servidor de fijas (solo uso local del profesor)."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent          # inkair/fijas
EXAMENES = RAIZ / "examenes"                           # PDFs, uno o varios por universidad
DATOS = RAIZ / "datos"                                 # base SQLite y temporales (no se suben)
BASE = DATOS / "fijas.db"

# La clave de Gemini se lee de un archivo local; nunca se imprime ni se guarda en el repositorio.
ARCHIVO_CLAVE = Path.home() / "robotica-remota/portal-datos/gemini.key"

# "cadena": los agentes usan la misma cadena de proveedores que la plataforma (Groq → Gemini → OpenRouter → local),
#           leída de portal-datos/llm/proveedores.json; si uno falla o llega a su límite, entra el siguiente.
# "local":  todo con Ollama en esta PC.   "gemini": solo Gemini (requiere facturación activa).
PROVEEDOR = "cadena"
ARCHIVO_PROVEEDORES = Path.home() / "robotica-remota/portal-datos/llm/proveedores.json"
OLLAMA = "http://localhost:11434"
MODELO_LOCAL = "qwen3-fijas"   # qwen3:8b con contexto fijo (no recargar)
VECTORES_LOCAL = "bge-m3"

MODELO_LECTURA = "gemini-flash-latest"      # lee los exámenes (una sola vez)
MODELO_AGENTES = "gemini-flash-latest"      # meta-agente, especialistas y control
MODELO_RESPALDO = "gemini-flash-lite-latest"
MODELO_VECTORES = "gemini-embedding-001"

PUERTO = 8790
CANDIDATAS = 1
# En Groq gratis cada modelo tiene su propio límite (100 pedidos/día, 8000 tokens/min): el redactor usa el modelo
# principal de la cadena y estos roles, uno más liviano, para repartir el consumo.
MODELO_LIGERO_GROQ = "openai/gpt-oss-20b"
ROLES_LIGEROS = {"verificador", "corrector_tikz"}          # candidatas por ronda (1 cabe en los planes gratuitos)

CURSOS = ["Aritmética", "Álgebra", "Geometría", "Trigonometría", "Física", "Química"]

UNIVERSIDADES = {
    "UNMSM": {"nombre": "Universidad Nacional Mayor de San Marcos",
              "alias": ["unmsm", "san marcos", "sanmarcos", "decana", "sm"]},
    "UNI": {"nombre": "Universidad Nacional de Ingeniería", "alias": ["uni", "ingenieria"]},
    "UNFV": {"nombre": "Universidad Nacional Federico Villarreal", "alias": ["unfv", "villarreal", "villa real"]},
    "UNAC": {"nombre": "Universidad Nacional del Callao", "alias": ["unac", "callao"]},
    "UNALM": {"nombre": "Universidad Nacional Agraria La Molina", "alias": ["unalm", "agraria", "la molina", "molina"]},
    "UNSA": {"nombre": "Universidad Nacional de San Agustín", "alias": ["unsa", "san agustin", "arequipa"]},
    "UNSAAC": {"nombre": "Universidad Nacional San Antonio Abad del Cusco", "alias": ["unsaac", "san antonio abad", "cusco"]},
    "UNT": {"nombre": "Universidad Nacional de Trujillo", "alias": ["unt", "trujillo"]},
    "UNCP": {"nombre": "Universidad Nacional del Centro del Perú", "alias": ["uncp", "centro", "huancayo"]},
    "PUCP": {"nombre": "Pontificia Universidad Católica del Perú", "alias": ["pucp", "catolica"]},
}

ALIAS_CURSOS = {
    "Aritmética": ["aritmetica", "arit", "ari"],
    "Álgebra": ["algebra", "alg"],
    "Geometría": ["geometria", "geo", "geom"],
    "Trigonometría": ["trigonometria", "trigo", "trig"],
    "Física": ["fisica", "fis"],
    "Química": ["quimica", "qui", "quim"],
}
