# Zoovio Seamless Continuity — cierre de atención

La acción existente «Consulta» de una cita en la agenda ahora guarda el evento clínico y cierra la cita en una sola transacción Firestore. El peso de la mascota propia, cuando procede, también forma parte de la transacción. No se cambia el horario registrado.

La identidad del evento es rec_appt_<appointmentId> y el vínculo se conserva en structuredPayloadJson.sourceAppointmentId con el tipo general existente. No se introducen campos nuevos ni se amplían reglas. La transacción lee la cita vigente y comprueba paciente, propietario, clínica, titular, sede, horario y estado. Si cambió o se cerró, no escribe nada; una segunda ejecución no crea un evento nuevo. La interfaz bloquea el cierre repetido y remite al historial/adendas.

El propietario recibe el estado y el evento desde las suscripciones existentes de Firestore, sin una segunda copia. Los registros clínicos antiguos y las consultas no vinculadas conservan su comportamiento; esta primera implementación cubre el cierre rápido desde la agenda, no el flujo SOAP completo.

Pruebas unitarias de identidad/contexto y extensión del escenario móvil con Firebase Emulator para verificar vínculo persistente, historial del propietario y bloqueo de cierre repetido. No publicar hasta superar la suite completa.
