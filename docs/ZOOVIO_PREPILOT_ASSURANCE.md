# Zoovio — Validación integral previa al piloto

La siguiente etapa de consolidación tras Excellence es la validación integral de preproducción, sin funciones nuevas ni rediseño y sin modificar autorización, datos reales o cuotas.

- Seguridad: preservar superficies de alerta, estados seleccionados y permisos; clasificar HTTP 401/403/429/503/504 sin mostrar cuerpos privados ni reintentar operaciones.
- Estabilidad: pruebas de regresión de panel padre e hijo, temas, reducción de movimiento, entrada a demos y estado de salud.
- Fluidez: reproducir la respuesta de Accesos rápidos en tarjetas internas explícitas; contenedores de sección estáticos, sin traslación ni interacción persistente en pantallas táctiles.

## Criterios de salida
- Build y lint, pruebas unitarias, reglas de Firestore/Storage y E2E completos.
- Verificar correo de autenticación en bandeja real antes de habilitar registro público; no sustituir evaluación por una demo.
- Confirmar identidad de commit en producción y salud del servicio; observación de ambas demos.
- No ampliar infraestructura ni abrir el registro público durante esta etapa.

## Cierre de implementación
- Visual Consistency / Cognitive Clarity: métricas y estados legibles, estado vacío explícito con una acción principal; no modificar los paneles ni animaciones aprobadas.
- Responsive Assurance / Interaction Precision: acciones con ajuste de línea y objetivo táctil, contención local de tablas, sin cambios de navegación.
- Accessibility Assurance: foco del sistema en contraste forzado, reflujo en móvil y regresión de foco en búsqueda.
- Security Assurance: reinicio del estado de cuenta al cambiar identidad, guardas para respuestas tardías de perfil/mascotas/privilegios y persistencia de caché.
- Stability / Data Integrity: exclusión síncrona de guardados de mascota, documento, consulta y peso, protección de salida durante operaciones en curso. Eliminar la siembra implícita de datos locales o de ejemplo en cuentas reales vacías; no borrar registros existentes.
- Performance Assurance: memoización de contadores de notificaciones; sin nuevas redes, dependencias o consultas.
- Operational Assurance: pruebas de matriz de permisos de los seis módulos, guardas de sesión, exclusión de escrituras, demo de propietario/veterinaria, navegación/teclado y móvil.

La verificación de roles por unidades no sustituye emuladores ni la prueba de una sesión administrativa real. No certificar apertura del piloto hasta completar suite CI, pruebas de reglas y entrega de correo real.
