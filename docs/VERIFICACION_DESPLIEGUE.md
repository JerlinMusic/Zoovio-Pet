# Verificar y ensayar una publicación
1. Anota los commits completos, el despliegue nuevo y el último que ya se verificó.
2. Ejecuta `node scripts/check-release.mjs <commit-completo>`. Render y Vercel deben responder con el mismo commit. Una respuesta sin versión no se considera confirmación; para versiones anteriores, verifica el identificador de despliegue y el hash de los archivos publicados.
3. Google AI Studio: sincroniza desde GitHub y comprueba el cambio en la vista previa. Sin identificador exacto no atribuyas paridad por SHA a esa vista.
4. Para simular una divergencia y el regreso a la versión anterior, ejecuta `node scripts/check-release.mjs --self-test`. No usa la red ni cambia producción.
5. No reviertas un despliegue real sin autorización. Comprueba compatibilidad antes; nunca reviertas Firestore ni elimines expedientes como parte de una reversión de la interfaz.
