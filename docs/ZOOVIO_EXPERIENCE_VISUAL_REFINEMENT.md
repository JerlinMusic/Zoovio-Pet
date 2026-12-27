# Experience & Visual Refinement — «Mejorar diseño Zoovio Pet»

Aplicado sobre la base visual `0768e2e` junto con las 140 oportunidades
(`docs/ZOOVIO_VISUAL_EXPERIENCE_140.md`), sin implementar literalmente
las 70/140 donde se solapan o ya están resueltas. Identidad, colores,
logo y tipografía conservados. Capa: sección final de
`src/visual-polish-2026.css`.

## 15 prioritarias
- Visuales implementadas: espaciados de sección y `scroll-margin` bajo
  el encabezado, tarjetas con radio/sombra consistentes (capas previas),
  escala tipográfica fluida h1/h2, botones con radio/peso/estado activo
  y ≥44–46px, iconografía sin deformación (`flex:none`), notificaciones
  con radio y legibilidad, formularios con etiquetas semibold y foco
  visible, estados de carga con altura mínima (sin saltos), modales con
  radio y límites de viewport, responsive móvil.
- Estructurales: componentes compartidos y estados normalizados ya
  existen (capas CSS comunes, badges/chips, botones `pp-btn`/`zm-btn`);
  navegación entre módulos simplificada en la cola estructural (#25);
  rendimiento: bundle inicial medido en build (gzip JS ~473 KB, CSS
  ~86 KB) sin añadir dependencias; pruebas visuales: specs E2E
  existentes (landing pública, armonía visual, overflow responsive).
- Diferido con razón: refactor de componentes compartidos en código
  (riesgo de regresión sin beneficio visual inmediato; la capa CSS ya
  normaliza), regresión visual automatizada con capturas (exige
  baseline aprobado y CI estable; el runner sigue inestable).

## Por módulo
- Pet/Vet/Health/Connect/PetBot/Admin/Market: ver mapa 140; esta capa
  añade solo lo transversal no duplicado (tipografía, botones, foco,
  carga, modales, navegación táctil ≥44px).

## Paso siguiente (agente principal, Chrome de Jerlin)
Cargar el proyecto desde GitHub en Google AI Studio con el SHA final
de `main` indicado en el informe de cierre, confirmando antes de
cualquier sincronización que sobrescriba archivos. No ejecutado por
este frente: requiere el Chrome de Jerlin.

Sin secretos, costos ni infraestructura; correo apagado sin dominio;
reglas Firestore pendientes de publicación manual.
