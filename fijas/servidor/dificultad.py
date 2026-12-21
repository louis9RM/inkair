"""Control de dificultad tomado de KAQG (github.com/mfshiu/kaqg, licencia MIT, © mfshiu):
rasgos de la pregunta con 3 niveles, combinados con pesos para alcanzar una dificultad objetivo.
Adaptado al español y a preguntas de ciencias (se quitan los rasgos pensados para preguntas de texto)."""
import random
from itertools import product

RASGOS = [
    ("Longitud del enunciado", [
        "Enunciado corto y directo (hasta 25 palabras).",
        "Enunciado de longitud media (25 a 45 palabras), con todos los datos necesarios.",
        "Enunciado largo (más de 45 palabras) con una situación o figura que hay que interpretar."]),
    ("Nivel cognitivo (Bloom)", [
        "Aplicación directa de una fórmula o propiedad.",
        "Requiere relacionar dos ideas o propiedades del tema.",
        "Requiere análisis: varios pasos, elegir una estrategia o combinar temas."]),
    ("Parecido entre alternativas", [
        "Alternativas claramente distintas entre sí.",
        "Alternativas moderadamente parecidas.",
        "Alternativas muy parecidas, que difieren en detalles (signo, factor, unidad)."]),
    ("Distractores atractivos", [
        "Una alternativa incorrecta muy atractiva (error típico del alumno).",
        "Dos alternativas incorrectas muy atractivas.",
        "Tres o más distractores que corresponden a errores típicos."]),
]
PESOS = [1, 1.5, 1, 1.2]                 # en KAQG el nivel cognitivo y los distractores pesan más
OBJETIVO = {"baja": 6.0, "media": 7.5, "alta": 9.5}


def combinacion(dificultad: str) -> list[str]:
    """Una combinación al azar de niveles cuyo puntaje ponderado cae en objetivo ± 0.7 (método de KAQG)."""
    s = OBJETIVO.get(dificultad, OBJETIVO["media"])
    todas = list(product(range(1, 4), repeat=len(RASGOS)))
    random.shuffle(todas)
    elegida = next((c for c in todas if abs(sum(x * w for x, w in zip(c, PESOS)) - s) <= 0.7), (2,) * len(RASGOS))
    return [f"- {nombre}: {niveles[n - 1]}" for (nombre, niveles), n in zip(RASGOS, elegida)]
