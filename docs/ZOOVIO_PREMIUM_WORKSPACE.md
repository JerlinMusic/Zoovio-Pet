# Zoovio Premium Workspace

Objetivo: transmitir confianza, profesionalismo y calidad sin obligar al tutor ni al veterinario a aprender nuevos flujos.

## Dirección visual
- Superficies neutras, morado institucional para identidad y contexto activo, turquesa para acciones principales.
- Resumen del tutor: preparación de consulta y nueva mascota por delante de preferencias; QR de emergencia visible sin abrir menús.
- Jornada veterinaria: acceso principal a consulta, accesos frecuentes y resumen operativo legibles; se mantienen filtros, estados y acciones existentes.
- Consulta: contexto del paciente desde el encabezado, etapa activa diferenciada, campos con etiquetas legibles, foco y objetivos táctiles de al menos 44 px.
- Menú y privacidad: sección actual identificable, coherencia de iconos; sin incorporar nuevas preferencias push.
- Adaptación a móvil, tema oscuro y navegación por teclado con las rutas y componentes actuales.

## Límites
No modifica autenticación, permisos, reglas, persistencia clínica, notificaciones, endpoints, dependencias ni proceso de arranque. No introduce datos duplicados. Las etapas siguen bajo validación del flujo existente; el QR de emergencia no queda oculto.

## Puerta de calidad
Pruebas E2E en la suite de refinamiento: acciones del tutor en ambos temas, tamaño de controles y ausencia de overflow; jornada profesional, paciente, etapa activa y conservación del borrador. CI integral antes de integrar; despliegue y comprobación visual después.
