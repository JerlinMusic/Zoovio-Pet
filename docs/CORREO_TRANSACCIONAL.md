# Plan de activación del correo transaccional de Zoovio Pet

Fecha: 2026-12-26 (America/Bogota). Estado: capa implementada en PR, **apagada por
defecto**. Nada de esto está activo en producción hasta que Jerlin complete los
pasos de activación y autorice encender la bandera.

## Por qué

Firebase Support (caso 10461253, respuesta del 2026-12-08) confirmó que las
plantillas nativas de Firebase Auth no se desbloquean en general. Alternativas:
A) correo personalizado con Firebase Admin SDK + proveedor externo
(recomendada por Firebase), B) pedir modificación manual de plantillas.
Jerlin eligió la A el 2026-12-26, con tres condiciones: no perder usuarios, no
interrumpir la autenticación y no generar costos sin autorización.

## Auditoría del estado anterior (main 6c71906)

- Todo el correo de autenticación era nativo de Firebase desde el cliente:
  verificación al registrar propietario y veterinario
  (`AuthRegistrationModal.tsx`), verificación tras acceso social
  (`App.tsx`, `AuthLanding.tsx`), reenvío de verificación (`App.tsx`,
  `AuthRegistrationModal.tsx`) y recuperación de contraseña
  (`AuthRegistrationModal.tsx`). Sin `actionCodeSettings` personalizado.
- Cambio de correo: **no existía** flujo en la interfaz.
- Firebase Admin SDK (`firebase-admin`) ya está en el backend
  (`src/lib/firebaseAdmin.ts`), pero generar enlaces de acción exige
  credenciales de cuenta de servicio; el código ya contempla que en el plan
  actual puede no haberlas (`hasAdminCredentials()`), y en ese caso todo cae
  al flujo nativo.
- Variables existentes (solo nombres): `APP_URL`, `FIREBASE_PROJECT_ID`,
  `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_CONFIG`, entre otras. Ninguna de
  correo transaccional.

## Qué quedó listo en el PR

- Servicio backend `src/lib/transactionalEmail.ts`: proveedor intercambiable
  Resend o Brevo por API HTTP (sin SDK nuevo), plantillas HTML y texto con
  identidad Zoovio (morado #520077, turquesa #00cbb5, acción #006e65) para
  verificación, recuperación, cambio de correo, bienvenida, invitación de
  clínica y aviso de seguridad, en español colombiano.
- Enlaces seguros generados con Admin SDK
  (`generateEmailVerificationLink`, `generatePasswordResetLink`,
  `generateVerifyAndChangeEmailLink`); Firebase Auth sigue siendo la
  autoridad de identidad.
- Rutas `POST /api/auth-email/{verification,password-reset,change-email,
  welcome,security-notice,clinic-invite}` con límite anti-abuso reutilizando
  el limitador existente, respuesta genérica en recuperación (sin enumerar
  cuentas) e invitación de clínica solo con claim admin.
- Cliente con respaldo nativo (`src/lib/authEmailClient.ts` + envoltorios en
  `src/lib/firebase.ts` con la misma firma): si el backend responde
  `mode:"native"`, no responde o la red falla, se usa Firebase nativo. Los
  puntos de llamada existentes no cambiaron.
- Bandera `ZOOVIO_TRANSACTIONAL_EMAIL_ENABLED` apagada por defecto en
  `render.yaml` y `.env.example` (solo nombres, sin valores ni secretos).

## Costos del plan gratuito (verificados el 2026-12-26 en fuentes oficiales)

- **Resend** (recomendado primero): plan Free $0/mes, 3.000 correos/mes,
  máximo 100/día, 3 dominios. Fuente oficial:
  https://resend.com/pricing y
  https://resend.com/docs/knowledge-base/what-is-resend-pricing
- **Brevo** (alternativa): plan Gratis $0, 300 envíos/día (no se acumulan),
  hasta 100.000 contactos, sin tarjeta; la cuenta debe ser aprobada para
  enviar. Fuente oficial:
  https://help.brevo.com/hc/es/articles/208580669-FAQ-Cu%C3%A1les-son-los-l%C3%ADmites-del-plan-Gratis
  y https://help.brevo.com/hc/es/articles/208589409-Informaci%C3%B3n-sobre-los-planes-de-precios-de-Brevo

Los planes cambian: reconfirmar en la página oficial antes de activar. Con el
volumen del piloto, cualquiera de los dos gratuitos basta; superar el límite
diario hace que el proveedor rechace y el sistema caiga al correo nativo, sin
interrumpir la autenticación.

## Qué debe hacer Jerlin para activar (en este orden)

1. Crear la cuenta gratuita del proveedor elegido (Resend primero) con el
   correo del proyecto. No se creó ninguna cuenta en este trabajo.
2. Verificar un dominio propio de envío en el proveedor y publicar en el DNS
   los registros que este indique: DKIM, SPF y DMARC. Sin dominio verificado
   no se debe enviar a usuarios reales (spam y suplantación). Si aún no hay
   dominio propio, este es el paso que falta decidir.
3. Confirmar credenciales Admin de Firebase para el backend (cuenta de
   servicio) y cargarlas en Render como secreto
   (`GOOGLE_APPLICATION_CREDENTIALS` o el mecanismo que ya use el servicio).
   Sin esto, los correos con enlace siguen nativos aunque el proveedor esté
   listo; bienvenida, invitación y avisos sí podrían enviarse.
4. En Render, cargar como secretos (nunca en código ni en chat):
   `ZOOVIO_EMAIL_PROVIDER=resend` (o `brevo`), `RESEND_API_KEY` o
   `BREVO_API_KEY`, `ZOOVIO_EMAIL_FROM` con el remitente del dominio
   verificado, y `ZOOVIO_EMAIL_REPLY_TO` si se quiere.
5. Probar con la bandera aún apagada que todo sigue nativo, luego encender
   `ZOOVIO_TRANSACTIONAL_EMAIL_ENABLED=true` en Render y probar con una
   cuenta propia: registro (verificación), recuperación y reenvío. Revisar
   bandeja de entrada y spam.
6. Si algo falla, apagar la bandera: el sistema vuelve solo al correo nativo
   de Firebase, sin perder usuarios ni interrumpir el acceso.

## Orden seguro respecto a la cola de PR

Este PR se fusiona después de la cola #19–#25 y solo con CI verde completo,
con informe breve previo y despliegue sincronizado en Vercel, Render y
Cloudflare al mismo SHA. La activación con proveedor es un paso posterior,
con autorización expresa de Jerlin.

## Página propia de acción (/auth/action)

Rescatada del PR #27 e integrada a este enfoque: los enlaces de
verificación, recuperación y cambio de correo se reescriben hacia
`/auth/action` en el dominio de `APP_URL`. La página valida el código sin
consumirlo y exige confirmación explícita (botón o formulario), de modo
que los escáneres automáticos de enlaces no queman el código. Requiere que
el dominio de `APP_URL` esté en los dominios autorizados de Firebase Auth.
