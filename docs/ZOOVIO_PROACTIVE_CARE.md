# Zoovio Proactive Care — seguimiento operativo

- Panel clínico agrupado por mascota y tipo de registro: citas anteriores abiertas, órdenes de laboratorio abiertas, resultados registrados sin interpretación y tratamientos marcados activos.
- El alcance exige clínica exacta, sede cuando está seleccionada y autorización por categoría sanitaria; los registros sin sede no se incorporan a una sede específica. El panel no diagnostica, no infiere urgencia ni marca un examen como revisado.
- Se muestran cuatro grupos inicialmente, con expansión explícita. Cada acción selecciona el paciente y abre agenda, laboratorio o prescripciones. No se crean registros, mensajes, nuevos recordatorios ni llamadas a APIs.
- El inicio del tutor agrupa recordatorios de prioridad media de prevención y calendario de la mascota activa; evita duplicar citas y medicación ya visibles.
- Las pruebas unitarias verifican alcance, deduplicación, estados y agrupación; Playwright comprueba integración y navegación existente en demo. No se habilita registro público ni se modifica el plan Free.
