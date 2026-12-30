# Zoovio Adopta — diseño técnico inicial

## Alcance acordado
- Solo cuentas autenticadas de propietarios y clínicas aprobadas/activas pueden consultar el catálogo.
- Propietarios y clínicas pueden publicar y administrar sus propios avisos.
- Contacto principal: chat interno de Zoovio PET.
- Teléfono/WhatsApp externo: opcional, voluntario y separado del documento público.
- Estados visibles: `disponible` y `en_proceso`. Estados no visibles: `adoptada` y `retirada`.
- Zoovio Adopta es una experiencia transversal; no agrega un sexto módulo.

## Modelo de datos propuesto
- `adoptionListings/{listingId}`: proyección de catálogo con datos mínimos de la mascota, ciudad, fotos, estado y nombre visible del publicador. Sin UID, teléfono, correo, dirección ni datos clínicos completos.
- `adoptionPrivate/{listingId}`: UID del responsable, clínica vinculada y contacto externo opcional con consentimiento. Solo propietario del aviso y backend autorizado pueden leerlo.
- `adoptionReports/{reportId}`: reportes de abuso/engaño para moderación, con acceso restringido a Zoovio Admin.
- Imágenes en Storage bajo `adoption/{publisherUid}/{photoId}.{ext}`; reglas limitan escritura al publicador y lectura a usuarios elegibles.
- Conversaciones: usar el sistema de chat directo existente; crear una conversación contextual con referencia al aviso y participantes autorizados. No almacenar mensajes dentro del documento del aviso.

## Reglas de negocio
1. Un aviso se crea como `disponible`, con autor autenticado y tipo de publicador verificado.
2. El autor solo puede editar sus avisos; una clínica debe tener registro aprobado, clínica activa y permiso operativo.
3. El contacto externo solo se guarda cuando existe consentimiento explícito y en documento privado.
4. El estado `adoptada` o `retirada` elimina inmediatamente el aviso del catálogo activo. No borrar historial; conservar auditoría.
5. Los avisos tienen vigencia inicial de 30 días y requieren renovación/confirmación del responsable; no se debe ocultar automáticamente sin avisar.
6. No publicar ubicación exacta, dirección residencial, datos de documentos ni expediente clínico.
7. Moderación: reportar aviso, limitar publicaciones, revisión administrativa y trazabilidad de cambios.

## Consultas e índices
- Catálogo: where status in [disponible, en_proceso], orderBy updatedAt desc; filtros opcionales species, department, city.
- Índices compuestos Firestore para status + species + department + updatedAt, y status + department + city + updatedAt.
- Paginación por cursor; no descargar todo el catálogo.
- Cambios de estado deben escribir auditoría en una transacción/backend confiable.

## Seguridad y privacidad
- No confiar en filtros de interfaz: las reglas deben exigir cuenta verificada.
- Separar la colección pública de la privada para evitar exposición accidental por reglas/listados.
- Validar en servidor la titularidad, rol de cuenta, estado de clínica y transiciones de estado.
- No usar Firebase UID como identificador visible.
- Chat interno debe comprobar que el solicitante y publicador son cuentas habilitadas y que la referencia al aviso está vigente.
- Los datos de contacto externo nunca deben estar en documentos consultables por todos los usuarios.

## Secuencia de implementación
- Fase 1: dominio, validación, proyección pública y pruebas unitarias (este cambio).
- Fase 2: reglas Firestore/Storage, endpoints transaccionales y pruebas negativas de autorización.
- Fase 3: catálogo y formulario dentro de Zoovio Pet y Zoovio Vet; filtros y gestión de avisos.
- Fase 4: integración con chat, moderación Admin, accesibilidad, móvil y E2E.
- Fase 5: pilotaje con cuentas controladas; no migrar ni alterar mascotas/expedientes existentes.

## Criterios de aceptación
- Cuenta no autenticada o tipo tienda no consulta ni publica.
- Propietario no modifica avisos ajenos.
- Personal clínico actúa solo bajo membresía/permiso de clínica activa.
- Número externo no aparece en consultas de catálogo ni respuestas de búsqueda.
- Adoptada/retirada deja de aparecer sin borrar historial.
- Reapertura de aviso cerrado requiere un flujo explícito de republicación, no una actualización directa.
