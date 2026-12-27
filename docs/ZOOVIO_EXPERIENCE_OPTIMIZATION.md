# Zoovio Experience Optimization

## Arranque estable
Reintento automático único por pestaña ante fallos transitorios de transporte del módulo inicial o App. El marcador no incluye datos personales ni clínicos, no se persiste fuera de la sesión y se elimina al completar App. No hay reintentos automáticos sin conexión, con almacenamiento de sesión bloqueado, ante excepciones lógicas o después de iniciar una sesión. Se mantienen la revalidación de HTML y recursos ausentes como 404 de Assurance. Pruebas de bloqueo persistente, fallo transitorio de entrada y App, recargas consecutivas, espera lenta y fallo de render.

## Rendimiento
Generación de PDF bajo demanda en historial, pasaporte y resumen sanitario. Verificar reducción real del grafo inicial con el presupuesto de bundle; el PDF sigue disponible y no se cambia su contenido. El código espera la descarga del módulo antes de exportar y verifica que la identidad autenticada no haya cambiado.

## Continuidad tutor-clínica
Preparación de consulta con bloqueo síncrono del envío y del cierre durante una escritura, notas conservadas en memoria, destino preseleccionado por cita y una identidad estable de solicitud por cuenta, mascota, destino y preparación. Reintentar el mismo envío no crea otra ficha; confirmar por lectura del servidor cuando la escritura es incierta. Diferenciar la confirmación de la ficha de la entrega auxiliar por chat. No hay cola de fichas compartidas ni envío automático tras reconexión. No se amplían los permisos ni se modifica Firestore Rules. Pruebas unitarias y emulador móvil con corte de red, recuperación, doble clic y reapertura.

Se requiere la suite integral de seguridad, build, E2E y emulador antes de fusión; la disponibilidad de la infraestructura externa no se garantiza con cambios de aplicación.

## Experience Optimization & Product Maturity (15 prioridades y top 7)

Etapa aprobada por Jerlin («Aplica todo») sobre los cinco módulos: Pet, Market,
PetBot IA, Vet y Admin. Auditoría previa: gran parte ya existía y no se duplicó.

- Continuidad de procesos, prevención de pérdida y recuperación de
  interrumpidos: ya existían (outbox offline con diario, protección
  `beforeunload`, `formSubmitResilience`, borradores separados de registros
  clínicos). Ahora el límite de errores permite «Reintentar sin recargar».
- Persistencia de contexto: implementado `src/lib/experienceContinuity.ts`
  (solo ids de navegación, caduca a 7 días, revalidado contra datos
  autorizados; nunca datos clínicos/personales/comerciales) y restauración de
  la mascota activa tras recargar en `App.tsx`. Ya existían favoritos y
  recientes (`workspaceMemory`).
- Estados inteligentes y errores recuperables: etiquetas de proceso en
  lenguaje claro y `describeRecoverableError` (sin conexión, permiso, cuota,
  genérico) con reintentabilidad y espera exponencial.
- Tablas grandes: `tableWindow` acota filas renderizadas con paginación
  segura. Virtualización completa diferida hasta medir listados reales.
- PetBot contextual, búsqueda transversal (Ctrl/Cmd+K), coherencia
  propietario-clínica, descubrimiento comercial, accesibilidad, rendimiento
  percibido (skeletons, diálogos diferidos, control de bundle) y E2E
  escritorio/móvil: ya existían. Diferidos con razón: ejecutar gestiones
  completas dentro del chat de PetBot (exige acciones verificables por
  operación), relevancia predictiva sin datos reales de uso, y auditoría con
  lector de pantalla / E2E en dispositivo real como evidencia de piloto.
- Top 7: contexto persistente, continuidad entre módulos, PetBot que
  acompaña, recuperación de interrumpidos, experiencia comercial continua,
  productividad clínica y validación automatizada quedan cubiertos por lo
  anterior, con las mismas salvedades diferidas.

## Cierre del piloto

Por orden de Jerlin la plataforma ya no muestra lenguaje de «piloto»: acceso
por invitación, demostración, datos de ejemplo, participantes y ayuda/soporte
son los términos visibles en los cinco módulos. Se conservan intactos los
identificadores internos de admisión, colecciones, reglas y tipos documentales
(`pilotAdmissions`, `consentimiento_piloto`) para no romper admisión, permisos
ni seguridad ni datos existentes; renombrarlos sería una migración de datos,
no un cambio visual.
