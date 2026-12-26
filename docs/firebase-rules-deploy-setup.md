# Conectar GitHub Actions con Firebase para desplegar reglas

El repositorio ya contiene `.github/workflows/firebase-rules-deploy.yml`. El flujo publica **solo Firestore Security Rules** en el proyecto `quantum-house-43rp2`, y únicamente después de que el CI completo de `main` termine correctamente.

La autenticación usa Workload Identity Federation (OIDC), sin descargar ni guardar una clave privada de cuenta de servicio.

## Requisitos en Google Cloud

1. En el proyecto de Google Cloud que administra Firebase, crea un Workload Identity Pool y un proveedor OIDC de GitHub Actions para `https://token.actions.githubusercontent.com`.
2. Configura el mapeo de atributos para identificar el repositorio y restringe el proveedor al repositorio `JerlinMusic/Zoovio-Pet` y a la rama `refs/heads/main`.
3. Crea una cuenta de servicio dedicada para este despliegue. No uses la cuenta personal del propietario.
4. Otorga a esa cuenta el rol `roles/firebaserules.admin` en el proyecto `quantum-house-43rp2`. Es el rol específico de administración de Firebase Security Rules; no hace falta asignar Owner o Editor del proyecto.
5. En la cuenta de servicio, permite que el principal federado del repositorio la suplante mediante `roles/iam.workloadIdentityUser`. Restringe el principalSet al atributo del repositorio `JerlinMusic/Zoovio-Pet`.

## Configuración en GitHub

En el repositorio, abre **Settings → Secrets and variables → Actions → New repository secret** y crea:

| Nombre | Valor |
|---|---|
| `GCP_WIF_PROVIDER` | Nombre completo del proveedor: `projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/providers/PROVIDER_ID` |
| `GCP_SERVICE_ACCOUNT` | Correo de la cuenta de servicio creada, por ejemplo `firebase-rules-deployer@quantum-house-43rp2.iam.gserviceaccount.com` |

Sustituye `PROJECT_NUMBER`, `POOL_ID`, `PROVIDER_ID` y el correo por los identificadores reales de tu configuración. Nunca guardes una clave JSON ni pegues credenciales en el repositorio.

## Verificación

Después de guardar ambos secretos, el flujo de reglas se ejecutará cuando un cambio validado llegue a `main`. También se puede iniciar manualmente desde **Actions → Firebase Firestore Rules Deployment → Run workflow**. La publicación solo se considera completa cuando la ejecución muestra `success` y Firebase confirma la publicación del ruleset.

Si la federación, los permisos IAM o los secretos faltan, el despliegue debe fallar de forma explícita; no se debe abrir el registro público en producción antes de que Firestore tenga las reglas nuevas.
