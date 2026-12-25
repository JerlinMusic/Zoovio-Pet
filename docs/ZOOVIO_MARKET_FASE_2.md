# Zoovio Market 1.0 — Fase 2

Inventario concurrente, carrito persistente multivendedor, checkout con subpedidos por proveedor y arquitectura de pagos Wompi Colombia. Los cobros reales permanecen desactivados mientras falten credenciales comerciales.

## Colecciones

| Colección | Uso en Fase 2 |
|---|---|
| `market_inventory` | Stock y `reservedStock`. Reservas y descuentos en transacción de servidor. |
| `market_carts` | Carrito persistente por UID autenticado. |
| `market_orders` | Pedido principal, subpedidos por proveedor e idempotencia. |
| `market_shipments` | Envíos aislados por `providerId`. |
| `market_payments` | Intentos, webhook, reembolsos y conciliación. Sin datos de tarjeta. |
| `market_promotions` | Cupones y promociones validados en servidor. |
| `market_audit_logs` | Checkout, pagos, cancelaciones y decisiones admin. |

Las escrituras de cliente siguen denegadas. Express verifica el ID token de Firebase, salvo el webhook de pagos, que exige checksum Wompi.

## Inventario y checkout

- Disponible = `stock - reservedStock`.
- El checkout reserva existencias de forma atómica. Dos solicitudes concurrentes no pueden vender la última unidad.
- Cancelar o expirar un pedido `pendiente_pago` (30 minutos) libera la reserva.
- El servidor ignora precios del cliente y recalcula subtotales, envíos, cupones y total.
- Una `idempotencyKey` evita pedidos duplicados.

## Pagos

Adaptador Wompi Colombia:

- `POST /api/market/payments/init` verifica token, pedido y monto.
- `POST /api/market/payments/webhook` verifica checksum SHA-256 e idempotencia por evento/transacción.
- Un pedido solo pasa a `pagado` con webhook firmado y monto coincidente.
- Si faltan credenciales, init responde `pasarela_no_configurada` / `pendiente_configuracion_comercial` y el pedido sigue pendiente.

Variables requeridas (no se escriben en `.env` ni en producción desde este cambio):

- `WOMPI_PUBLIC_KEY`
- `WOMPI_PRIVATE_KEY`
- `WOMPI_EVENTS_SECRET`
- `WOMPI_INTEGRITY_SECRET`
- `WOMPI_ENV` (`sandbox` por defecto)

## Comisión

Comisión de plataforma: 10% del neto de mercancía por subpedido. Liquidación = neto + envío − comisión.

## Fase 3 recomendada

Zoovio Shopping AI sobre el catálogo oficial, recomendaciones y recompra usando pedidos reales, sin mezclar datos clínicos.
