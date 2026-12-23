# Validación de Zoovio PET sin GitHub Actions
Usa una copia limpia del repositorio privado en Linux, macOS o WSL, con Node 22 actualizado, Java 21 y Bun instalados. Deja libres los puertos locales de los emuladores (8080, 9099 y 9199) y de la aplicación de pruebas.
```sh
bun install --frozen-lockfile
npm exec -- playwright install chromium
node scripts/validate-local.mjs
```
No copies archivos .env ni credenciales del entorno real. Se usan emuladores en localhost y datos sintéticos. No inicia un despliegue, habilita servicios de pago ni modifica la protección de ramas.
El comando se detiene si alguna etapa falla. Registra el resultado y el commit exacto en la PR. Ejecutarlo no sustituye ni reactiva GitHub Actions.
