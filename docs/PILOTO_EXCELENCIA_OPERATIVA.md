# Zoovio PET — Excelencia operativa (piloto controlado)

## Propósito
Medir si propietarios y veterinarios completan tareas existentes sin ayuda, con menos interrupciones. No abrir registro público ni modificar producción, facturación, permisos o historia clínica.

## Protocolo
1. Invitar individualmente, con consentimiento y sin solicitar datos clínicos reales, a 5–8 propietarios y 5–8 profesionales inicialmente. No interpretar esta muestra como representativa.
2. Usar la demo aislada y el panel **Excelencia operativa → Evaluar tareas**. Un observador distinto del participante registra el resultado. Reiniciar la demo antes de cada tarea, seleccionar perfil y tarea, iniciar medición; no orientar hasta que el participante solicite ayuda.
3. Marcar los errores observados (desvíos, fallos de comprensión o navegación), finalizar como sin ayuda, con ayuda o no completada. Exportar CSV por sesión antes de salir. Si cambia perfil o reinicia durante una tarea, cancelar la medición; las terminadas permanecen en memoria.
4. Repetir en escritorio y web móvil. No incluir nombres, identificadores, texto clínico ni capturas de expedientes en el informe. El CSV solo contiene código de tarea, rol, resultado, tiempo, activaciones observadas y errores. No hay telemetría automática ni escrituras de resultados en Firebase.
5. Comparar intentos por tarea, mediana del tiempo, cumplimiento independiente, errores y comentarios verbales anónimos. Medir rendimiento en condiciones comparables (mismo dispositivo/red): LCP, INP y tamaño JS. Priorizar fricciones recurrentes por impacto y frecuencia. No declarar éxito de usuarios a partir de Playwright.

## Criterios de salida
- Calendario desde inicio: una acción directa.
- Próxima cita y consulta clínica: objetivo ≥90% de participantes sin ayuda, declarar denominador y dispositivo.
- Retomar consulta: sin pérdida ni cruce de borradores; simular interrupción en datos ficticios.
- Sin regresiones de permisos, publicación clínica, seguridad, ni costes.
- No habilitar registro público; realizar las pruebas autenticadas reales en staging autorizado con cuentas de prueba y permisos limitados antes de abrir piloto con datos reales.

## Registro de evidencia
La interfaz local calcula resultados por intento; no identifica participantes ni deduplica intentos como usuarios únicos. Para estimar porcentaje de usuarios, el observador debe usar una primera tentativa por tarea por participante y agregar los CSV fuera de la aplicación, manteniendo anonimato. Sin datos, mostrar “Sin mediciones todavía”. Pruebas automatizadas son evidencia técnica, no investigación con humanos.

## Puerta de calidad previa a nuevas funcionalidades
- Ejecutar quality.spec.ts en escritorio y móvil: calendario directo, consulta tras seleccionar paciente, navegación por teclado y retorno de foco. Mantener las pruebas de aislamiento de borradores y permisos.
- Registrar LCP de laboratorio, DOMContentLoaded y latencia de acción hasta dos cuadros de render después de verificar destino. Esta última incluye automatización y NO es INP. Adjuntar JSON por escenario, navegador y ejecución.
- Objetivos de campo (percentil 75, por dispositivo): LCP ≤2,5 s, INP ≤200 ms, CLS ≤0,1. No inferirlos de una ejecución sintética ni activar telemetría real sin autorización.
- Revisar manualmente contraste, zoom, lector de pantalla, foco visible/no oculto, tamaño de objetivos táctiles, errores de formularios y reducción de movimiento. Las pruebas de teclado cubren una parte de accesibilidad, no certifican WCAG.
- En clínica, mantener una acción desde paciente seleccionado hasta modo consulta; verificar borrador separado por paciente y confirmación explícita al guardar. No automatizar prescripción ni firma.
- Priorizar pérdida de datos, bloqueo de tareas, accesibilidad y seguridad por encima de mejoras cosméticas. Repetir mediciones tras cada corrección; ningún dato sintético equivale a una observación humana.
- Condición de paso: CI verde y validación autenticada en staging con cuentas de prueba; luego observar participantes consentidos. Registro público cerrado, sin facturación nueva ni cambios en reglas productivas.
