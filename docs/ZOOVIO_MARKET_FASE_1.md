# Zoovio Market 1.0 — Fase 0 y Fase 1

## Fase 0 · Diagnóstico

Zoovio PET ya incluye un módulo visual **Zoovio Market** (`zoovio_tiendas`) con catálogo, carrito, pedidos y portal de proveedores persistidos en `localStorage`, más **Zoovio Shopping AI** sobre el backend Gemini existente. Ese módulo no usa colecciones `market_*`, no verifica proveedores en servidor y no aísla inventarios.

La Fase 1 agrega un marketplace independiente respaldado por Firestore y Express, sin retirar el catálogo de demostración ni Shopping AI.

## Colecciones

| Colección | Uso en Fase 1 |
|---|---|
| `market_categories` | Categorías y subcategorías |
| `market_providers` | Solicitudes y perfiles comerciales (`providerId` = UID de Firebase Auth) |
| `market_products` | Fichas de producto y estado de publicación |
| `market_inventory` | Existencias por producto, aisladas por `providerId` |
| `market_audit_logs` | Acciones administrativas y de proveedores |
| `market_carts`, `market_orders`, `market_payments`, `market_shipments`, `market_reviews`, `market_promotions` | Reservadas para Fase 2; denegadas en reglas |

Las escrituras de cliente están denegadas. El backend Express verifica el ID token de Firebase, el estado del proveedor y el rol admin.

## Criterios de aceptación de Fase 1

- Un visitante autenticado puede explorar categorías, buscar y filtrar productos publicados.
- Un usuario puede solicitar registro de proveedor y ver el estado de aprobación.
- Solo un proveedor `aprobado` puede crear o editar sus productos e inventario.
- Un proveedor no puede leer ni modificar productos o inventario de otro.
- Un administrador puede aprobar proveedores, moderar productos, gestionar categorías y consultar auditoría.
- El catálogo demo, el carrito local y Shopping AI siguen disponibles.
- No se activan pagos reales ni se modifican permisos clínicos.

## Fase 2 recomendada

Inventario concurrente, carrito persistente, pedido principal con subpedidos por proveedor, y arquitectura de pagos para Colombia con webhooks firmados, sin simular cobros exitosos.
