# Zoovio Market — experiencia pública y compra autenticada

## Alcance implementado

- Se habilita la ruta pública `/market` antes de la pantalla de inicio de sesión. Los visitantes pueden consultar el directorio y los catálogos sin autenticarse.
- El directorio se construye con los proveedores aprobados y el catálogo público existente; cada tarjeta permite entrar al catálogo filtrado de esa tienda.
- La navegación pública separa directorio, catálogo y categorías. Favoritos, carrito y pedidos solo aparecen en esta experiencia cuando existe una sesión con acceso de propietario.
- Las acciones de agregar al carrito en modo público muestran el acceso de inicio de sesión y no usan el carrito de demostración.
- La ruta pública entrega el token y el UID al componente comercial solo cuando la sesión tiene `canAccessOwnerWorkspace`.
- Se elimina el campo explícito `ownerUid` del DTO público de proveedor. Los campos de contacto, NIT, dirección y revisión permanecen únicamente en el registro privado.
- Se añaden estilos responsive para las tarjetas del directorio. Se conserva la navegación y el flujo demo del workspace de tienda existente.
- Se reutilizan las rutas públicas y los motores actuales. No se crean colecciones, módulos, servicios de pago ni infraestructura adicional.

## Archivos modificados

- `src/App.tsx`: ruta pública `/market` y carga diferida del escaparate.
- `src/components/zoovioMarket/MarketLivePublicStore.tsx`: directorio de tiendas, perfil/escaparate por tienda y bloqueo de compra para visitantes.
- `src/components/zoovioMarket/MarketStoreNav.tsx`: navegación condicionada por modo público y acceso de compra.
- `src/components/zoovioMarket/zoovio-market-live.css`: presentación responsive del directorio.
- `src/components/zoovioMarket/MarketLiveAiPanel.tsx`: adaptación de la proyección pública al contexto de catálogo IA existente.
- `src/market/types.ts`: separación del DTO público respecto al UID interno del registro privado.
- `src/market/publicProvider.test.ts`: prueba de exclusión de campos privados del DTO.

## Motores existentes reutilizados

Commerce, Vendor, Trust, Zoovio AI y Operations permanecen como están. El carrito, cotización, inventario reservado, pedidos padre/subpedidos, idempotencia, checkout, pagos y devoluciones no se reimplementan. Los endpoints de carrito y checkout existentes siguen exigiendo sesión Firebase en Express.

## Validación ejecutada

En un entorno temporal de validación, sobre la rama de trabajo:

- `npm run lint`: aprobado (TypeScript sin errores).
- `npm test`: aprobado, 393 pruebas, 0 fallos, 0 omitidas.
- `npm run build`: aprobado; Vite transformó 3.161 módulos y finalizó el build. Se mantienen advertencias del bundle sobre chunks superiores a 500 kB y dynamic imports inefectivos.
- `npm ci`: no aplica en el repositorio actual porque no contiene `package-lock.json`; la instalación de validación se realizó con `npm install` sin scripts, auditoría ni financiación.
- No se ejecutó la suite E2E ni pruebas con Firebase Emulator, credenciales de Wompi o cuentas reales.

## Límites y riesgos pendientes

- El modelo actual no tiene campos públicos para logotipo, portada, enlaces comerciales ni información de entrega segura. Las tarjetas usan una identidad visual genérica y muestran solo los datos comerciales ya disponibles; no se inventan activos ni tarifas.
- El ID público del proveedor todavía deriva del identificador interno del registro (que históricamente corresponde al UID de Firebase). No es un token de autenticación, pero es un identificador estable expuesto en el catálogo. Se recomienda separar `publicStoreId` de `ownerUid` mediante una migración compatible antes de escalar la exposición pública.
- El flujo de pago permanece sin cambios y no se han activado cobros reales.
- Se debe validar la navegación profunda `/market` en cada host y confirmar las reglas de fallback SPA de los dominios de producción antes de desplegar.
- Las capturas visuales y las pruebas E2E responsive en navegadores/dispositivos reales quedan pendientes.

## Producción

No se realizó merge ni despliegue manual o a producción. Al abrir el Pull Request, la integración Git de Vercel generó automáticamente un deployment de preview (sin target de producción); se verificó que `/market` responde HTTP 200. No se desplegó en Render ni Cloudflare. No se modificaron variables de entorno, reglas de Firebase, índices, credenciales ni recursos de infraestructura.
