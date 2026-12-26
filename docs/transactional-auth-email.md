# Zoovio PET — correo transaccional de Firebase Authentication

## Alcance de esta primera entrega

Esta integración reemplaza el envío nativo del cliente para dos flujos:
- Verificación de correo.
- Recuperación de contraseña.

Firebase Authentication continúa siendo la autoridad de identidad, contraseñas y códigos de acción. El backend genera los enlaces mediante Firebase Admin SDK y Resend entrega el mensaje HTML/texto de Zoovio PET. Los códigos no se generan ni se almacenan en el navegador.

## Variables requeridas en Render

Configurar como secretos/variables del servicio web, sin subir valores al repositorio:

- `RESEND_API_KEY`: clave de API privada de Resend.
- `AUTH_EMAIL_FROM`: remitente con formato `Zoovio PET <cuentas@TU-DOMINIO>`; el dominio debe estar verificado en Resend.
- `FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON`: contenido JSON de una cuenta de servicio del proyecto Firebase correcto. El `project_id` debe coincidir con `FIREBASE_PROJECT_ID`/el proyecto compilado. Conceder el permiso mínimo necesario para administrar usuarios de Firebase Authentication y generar enlaces de acción.
- `APP_URL`: origen HTTPS canónico de la aplicación, sin ruta privada. Su dominio debe estar autorizado en Firebase Authentication.

No pegar claves privadas ni API keys en GitHub, en el frontend ni en conversaciones. La cuenta de servicio debe mantenerse exclusivamente en el almacén de secretos del backend.

## Preparación externa

1. Crear un proyecto en Resend y verificar el dominio de envío siguiendo los registros DNS SPF/DKIM que muestre Resend. Configurar DMARC de acuerdo con la política del dominio.
2. Crear una API key restringida a envío de correo cuando Resend lo permita.
3. Obtener una cuenta de servicio del proyecto Firebase que usa Zoovio PET y concederle los permisos mínimos de Firebase Authentication.
4. Añadir el dominio de `APP_URL` a Authentication → Settings → Authorized domains en Firebase Console.
5. Configurar las cuatro variables anteriores en Render. No activar producción hasta verificar que el servicio reconoce la configuración y que la cuenta de servicio corresponde al proyecto correcto.

## Pruebas obligatorias antes de producción

- Registro por correo de propietario.
- Registro por correo de clínica veterinaria.
- Reenvío de verificación desde el estado de cuenta pendiente.
- Verificación con enlace válido, vencido y ya consumido.
- Recuperación de contraseña con cuenta existente, inexistente, deshabilitada y cuenta sin proveedor password.
- Comprobar que la respuesta pública de recuperación no revela si existe una cuenta.
- Límites por usuario/IP, errores del proveedor y fallos de credenciales.
- Confirmar que los enlaces se procesan mediante la página propia `/auth/action`. La verificación de correo requiere pulsar explícitamente «Confirmar mi correo»; el restablecimiento solo valida el código al cargar y cambia la contraseña después de que el usuario complete y envíe el formulario. Probar también escáneres automáticos de enlaces para confirmar que no consumen códigos ni completan acciones.

## Límites conocidos

- Esta entrega no reemplaza SMS ni los flujos OAuth.
- No incluye todavía bienvenida, invitaciones de clínica, avisos operativos, cambio de correo ni notificaciones generales.
- No modifica cuentas existentes, perfiles, reglas Firestore, datos clínicos, pagos ni módulos comerciales.
- Los límites de frecuencia actuales viven en memoria del proceso; para múltiples instancias o mayor volumen deberán trasladarse a un almacén compartido.
- No desplegar a producción hasta completar las pruebas y la configuración DNS/credenciales.
