# ZOOVIO PET — EXPERIENCE & VISUAL REFINEMENT (marco maestro)

Marco de todo el trabajo de cierre: cola integrada + visual `0768e2e` +
140 oportunidades + 15 prioritarias. Auditoría antes de modificar,
pulido visual y de experiencia, consolidación estructural justificada,
validación completa y despliegue controlado. Sin tocar identidad,
permisos, seguridad ni datos por razones visuales; sin servicios pagos.

## Cinco módulos (corrección de Jerlin por saturación)

Zoovio Pet, Zoovio Market, PetBot IA, Zoovio Vet y Zoovio Admin.
Health y Connect ya no son módulos separados en el marco: sus funciones
(expediente, cronología, documentos; conversaciones, coordinación)
viven dentro de Pet/Vet/PetBot sin perder funcionalidades ni duplicar
sistemas. Las capas 70/140 se leen con esa equivalencia.

## Auditoría por módulo (correcto / mejorable / defectuoso / estructural)

- **Zoovio Pet** — Correcto: pasaporte QR, indicador de mascota activa,
  registro progresivo, red de extraviadas. Mejorable: jerarquía de
  tarjetas/fotos, calendario, acciones rápidas (aplicado). Defectuoso:
  ninguno visual bloqueante detectado en esta capa. Estructural:
  navegación simplificada (#25) sin duplicados.
- **Zoovio Vet** — Correcto: compuertas de admisión/aprobación,
  aislamiento clínico RC2. Mejorable: tablas con encabezado fijo,
  agenda, fichas (aplicado). Defectuoso: borradores anti-pérdida aún
  sin diseño (diferido, no improvisar). Estructural: menús 12/9/7.
- **PetBot IA** — Correcto: confirmación antes de acciones sensibles,
  límites explicados, contexto autorizado. Mejorable: burbujas,
  tarjetas de acción, fuentes (aplicado). Defectuoso: ninguno en esta
  capa. Estructural: interfaz única del ecosistema, sin sistemas
  paralelos.
- **Zoovio Admin** — Correcto: roles y permisos verificables en backend.
  Mejorable: KPI, tablas, fichas, etiquetas (aplicado). Defectuoso:
  historial de acciones sin auditoría backend completa (diferido).
  Estructural: navegación administrativa coherente única.
- **Zoovio Market** — Correcto: exploración pública sin sesión, compra
  autenticada, lectura anónima cerrada (#19), facturas centralizadas.
  Mejorable: catálogo/PDP/comparador/carrito responsive (aplicado).
  Defectuoso: recuperación de carrito anónimo no garantizada
  (diferido hasta verificar backend). Estructural: Market integrado,
  no plataforma aislada.

## Validación y despliegue controlado

Local: TypeScript, unitarias 455/455, build (bundle medido). GitHub:
PR revisables fusionados con la excepción autorizada por Jerlin ante
CI inestable en el runner. Despliegue verificado por SHA en Vercel y
Cloudflare; Render con `checksPass` depende del CI de `main` y se
reporta exacto. Google AI Studio: paso con el Chrome de Jerlin desde
GitHub con el SHA final, confirmando antes de sobrescribir archivos.
Correo apagado sin dominio; reglas Firestore pendientes de publicación
manual; workflow de despliegue de reglas pendiente de subida manual
(la GitHub App no tiene permiso `workflows`).

## Paridad de navegación de tiendas (verificado, ya existía)

«Zoovio Market · Tienda» ya tiene paridad con «Zoovio Vet · Clínica» y
«Zoovio Pet · Propietario» en `ModuleDrawer`: 4 grupos desplegables
(Mi tienda, Catálogo, Pedidos, Ventas) y 9 opciones (Resumen, Mi
tienda, Productos, Servicios, Pedidos, Facturas, Logística, Ventas,
Extraviadas), definidos en `ZOOVIO_STORE_NAV_GROUPS`
(`src/lib/workspaceNavigation.ts`, con prueba de conteo 4/9). No se
añadió menú nuevo para no duplicar ni saturar; «Ver mi tienda en
Market» sigue siendo botón en Resumen, no opción de menú.
