# Zoovio PET — Visual & Experience Excellence (140 oportunidades)

10 visuales + 10 de experiencia por módulo (Pet, Vet, Health, Connect,
PetBot, Admin, Market), incorporadas sobre la base visual `0768e2e`
(landing pública, registro progresivo, indicador de contexto) y la cola
integrada, sin crear funcionalidades duplicadas. Implementación: capa
final en `src/visual-polish-2026.css` (sección «140 oportunidades»)
sobre las capas previas (8 aspectos, 21–40 y 70 por módulo) y sobre lo
ya construido en la cola (diferenciadores, estructural, facturas,
extraviadas, Market público, admisión piloto).

## Por módulo: implementado / diferido

### Pet
- Implementado: fotos y tarjetas de mascota con jerarquía y `object-fit`,
  pasaporte QR refinado (tarjeta, mini-QR con fondo blanco), calendario
  con estados y cifras tabulares, acciones rápidas ≥44px, notificaciones
  discretas, transiciones con `prefers-reduced-motion`, cambio de mascota
  sin perder contexto (indicador persistente de la base visual),
  pendientes y vigencias legibles, experiencia coherente móvil/escritorio.
- Diferido: gráficos de salud nuevos (requieren datos/series reales, no
  inventar indicadores clínicos).

### Vet
- Implementado: jerarquía de dashboard y fichas, tablas clínicas con
  encabezado fijo y cifras tabulares, agenda con codificación visual,
  paneles con mejor uso del espacio, contexto de consulta visible
  (indicador de rol/paciente), pendientes identificables.
- Diferido: prevención de pérdida al navegar con borradores clínicos
  (exige diseño de borradores separados y pruebas de emulador; no se
  improvisa en una capa visual).

### Health
- Implementado: expediente con presentación editorial, cronología e
  historial legibles, filtros por procedencia visibles, documentos con
  vistas previas, informes descargables con estilos de impresión
  (sin navegación ni PetBot, tarjetas sin corte), trazabilidad y
  distinción histórico/actual por etiquetas existentes.
- Diferido: comparación clínica entre períodos con gráficos nuevos
  (requiere series y validación clínica).

### Connect
- Implementado: burbujas con radio y corte de texto seguro, adjuntos con
  vista previa redondeada, contadores de no leídos, estados de envío con
  cifras tabulares, animación discreta de entrada (respetando
  reduced-motion), escritura móvil sin zoom iOS (16px), búsqueda y
  filtros de conversaciones existentes, contexto por mascota visible.
- Diferido: estados de entrega en tiempo real tipo doble-check (exige
  backend/presencia; no simular estados).

### PetBot
- Implementado: identidad y avatar, burbujas y jerarquía tipográfica,
  tarjetas de acción ≥44px, sugerencias tipo píldora, enlaces/fuentes
  legibles, acceso flotante discreto, confirmación antes de acciones
  sensibles y explicación de límites (comportamiento ya existente,
  reforzado visualmente), continuidad salud/clínicas/Market.
- Diferido: nuevas capacidades de gestión autónoma (fuera de alcance:
  PetBot orienta y confirma, no ejecuta sin autorización).

### Admin
- Implementado: KPI con cifras tabulares y tarjetas consistentes,
  tablas legibles con scroll horizontal controlado, fichas de
  usuarios/clínicas sin desborde, etiquetas de estado coherentes,
  alertas claras, navegación administrativa única (estructural).
- Diferido: historial de acciones administrativas completo (exige
  auditoría backend verificable; no fabricar trazabilidad).

### Market
- Implementado: portada comercial, tarjetas de catálogo consistentes con
  foto protagonista 4:3, ficha de producto estructurada, etiquetas de
  verificación/stock, comparación existente con dock flotante, búsqueda
  y filtros, exploración sin sesión (Market público), carrito/pedidos
  con cifras tabulares y cronología de seguimiento, responsive móvil
  (PDP a una columna, inputs sin zoom iOS), acompañamiento PetBot.
- Diferido: recuperación de carrito anónimo al iniciar sesión si el
  backend no lo garantiza hoy (verificar antes de prometerlo en UI).

## Límites respetados

Sin secretos, sin costos, sin infraestructura nueva, sin dominio,
correo transaccional apagado, reglas Firestore no publicadas por esta
vía (publicación manual pendiente).
