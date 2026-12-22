# Fijas — avance (21 de diciembre de 2026)

Plataforma para mostrar **fijas** de admisión en el en vivo de TikTok: se pide por chat, el sistema
**crea una pregunta nueva** (no copia) basada en los exámenes anteriores, y el profesor la resuelve en pantalla.

## Cómo usarlo (cada vez que prendas la PC)

Se necesitan **dos terminales abiertas**:

**Terminal 1: servidor de fijas** (los agentes)
```
cd ~/robotica-remota/inkair/fijas/servidor
../.venv/bin/python app.py
```
Listo cuando diga `Uvicorn running`.

**Terminal 2: la pizarra Inkair**
```
cd ~/robotica-remota/inkair
npm run dev
```
Abre la dirección que muestra (p. ej. `http://localhost:5173`).

**Pedir una fija:** `F4` (o el botón 🎯 Fijas) → escribe universidad + curso → Enter.

| Curso | Se puede escribir |
|---|---|
| Aritmética | `aritmetica`, `arit`, `ari` |
| Álgebra | `algebra`, `alg` |
| Geometría | `geometria`, `geo`, `geom` |
| Trigonometría | `trigonometria`, `trigo`, `trig` |
| Física | `fisica`, `fis` |
| Química | `quimica`, `qui`, `quim` |

Universidad: `unmsm`, `san marcos`, `sanmarcos`, `decana`, `sm`. Ejemplos: `unmsm geo`, `decana quimica`.
En la tarjeta: **↻** otra fija del mismo curso, **—** minimizar, **✕** cerrar, clic en la figura para ampliarla,
**⤓ a la hoja** para llevar la figura al cuaderno. La tarjeta se puede arrastrar.

## Qué está hecho

- **Inkair** (pizarra): letrero inferior con 21 escudos de universidades, mano con lápiz «THE CREATOR»,
  tarjeta de fija grande (sigla · curso, enunciado en LaTeX, figura, alternativas A–E; sin escudo ni estadísticas).
- **Exámenes:** `fijas/examenes/UNMSM/` → 4 solucionarios San Marcos 2027-I, **105 preguntas** de ciencias
  guardadas en `fijas/datos/fijas.db` (no se suben a GitHub).
- **Meta-agente:** creó 6 especialistas UNMSM (Aritmética, Álgebra, Geometría, Trigonometría, Física, Química)
  a partir de esas preguntas.
- **Cadena de agentes** por cada fija:
  1. Orquestador elige el tema (los que más salen; no repite en la noche).
  2. Búsqueda vectorial de preguntas parecidas (bge-m3 local).
  3. Redactor (especialista) crea la pregunta nueva + figura TikZ.
  4. **Verificador:** escribe el cálculo en Python y se ejecuta de verdad → siempre hay **una sola** alternativa
     correcta; si no, se descarta y se rehace (hasta 3 rondas).
- **Repositorios reutilizados:** EduAgentQG (flujo de agentes, sobre AutoGen), KAQG (control de dificultad),
  AutomaTikZ (corregir la figura con el error de compilación).
- **Modelos (gratis, open source):** misma cadena que la plataforma (`portal-datos/llm/proveedores.json`):
  Groq `gpt-oss-120b` (redactor) y `gpt-oss-20b` (verificador) → Gemini → OpenRouter → local `qwen3-fijas`
  (qwen3:8b en la RTX 2070 Super).
- **Tiempo:** ~7–10 s por fija con Groq; 1–3 min si cae al modelo local.

## Límites a tener en cuenta

- Groq gratis: 100 pedidos/día y 8000 tokens/min **por modelo** → alcanza para **50 fijas por día** (la meta).
- Gemini gratis: 20 pedidos/día (casi no sirve).
- OpenRouter: el modelo `qwen/qwen3.8-27b:free` **ya no es gratuito** (error 404). También afecta al tutor de la
  plataforma; no se tocó.
- Geometría con figura es lo más débil: a veces dos etiquetas quedan muy juntas en el dibujo.

## Pendiente / ideas

- Revisar la figura con un agente (que no se encimen las etiquetas).
- Más procesos de San Marcos (mientras más años, mejor la elección del tema).
- Otras universidades: crear `fijas/examenes/UNI/`, etc., y correr `../.venv/bin/python ingesta.py`
  (lee los exámenes nuevos y vuelve a crear los especialistas).
- Laptop: conectar por Tailscale (en la tarjeta → «Cambiar servidor» → `http://100.79.77.50:8790`).
- Opcional: un solo archivo `iniciar.sh` que prenda los dos programas.
- Opcional: cola de pedidos leyendo el chat del en vivo de TikTok.

## Archivos

| Archivo | Qué hace |
|---|---|
| `servidor/app.py` | Servidor (puerto 8790; solo esta PC y Tailscale) |
| `servidor/agentes.py` | Orquestador, redactor, verificador, cadena de proveedores |
| `servidor/verificador.py` | Ejecuta el cálculo en Python y compara con las alternativas |
| `servidor/meta_agente.py` | Crea los especialistas por curso |
| `servidor/ingesta.py` | Lee los PDF de exámenes |
| `servidor/figuras.py` | TikZ → imagen |
| `servidor/dificultad.py` | Dificultad (de KAQG) |
| `servidor/config.py` | Proveedor, modelos, cursos y universidades |
| `../src/fijas/` | Tarjeta y buscador dentro de Inkair |
