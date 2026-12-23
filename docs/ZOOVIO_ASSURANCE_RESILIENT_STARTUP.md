# Zoovio Experience Assurance — fase 3: arranque resiliente

Incidente: la vista previa de AI Studio ha mostrado un estado de inicio pendiente y, anteriormente, fallos de entrega del módulo App. La producción se abrió correctamente y la sección push se verificó en el original de AI Studio. No se atribuye el fallo exclusivamente a push sin una traza reproducible.

- Precalentamiento de los módulos críticos en Vite durante la vista previa.
- Firebase Messaging se carga bajo demanda y la espera de activación del service worker queda acotada.
- La pantalla de inicio distingue carga normal, conexión demorada y espera agotada. Una carga tardía aún puede completar por sí sola; no hay recargas automáticas durante una sesión.
- Las rutas de recursos obsoletos de producción devuelven un 404 real en lugar de HTML y el documento de entrada debe ser revalidado.
- Sin cambios en reglas, roles, datos clínicos ni permisos. No se elimina el trabajo push de AI Studio.

Se incorpora también la fase clínica ya validada en #35 sobre el main consolidado, evitando depender de un merge PR marcado no fusionable. Requiere CI integral y verificación de despliegue.
