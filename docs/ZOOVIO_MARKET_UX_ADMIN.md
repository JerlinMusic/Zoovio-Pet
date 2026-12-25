# Zoovio Market — experiencia visual y arquitectura administrativa

Ajustes paralelos sobre el módulo existente de Zoovio Market. No reconstruye Zoovio PET ni altera autenticación, permisos clínicos o pasarela.

## Experiencia y diseño

- Identidad visible **Zoovio Market** en la tienda oficial y en Zoovio Admin.
- Paleta morado `#39205D`, turquesa `#00A99A` y superficies blancas del sistema actual.
- Navegación lateral en escritorio y barra compacta desplazable en móvil: tienda, categorías, favoritos, carrito y pedidos.
- Tarjetas con imagen optimizada, insignias de marca/categoría/proveedor verificado, precio, disponibilidad y acciones rápidas.
- Búsqueda predictiva local/determinista sobre catálogo, categorías, marcas, especies y proveedores. Debounce, teclado y `listbox`. No consume Gemini.
- Imágenes con `loading="lazy"`, `decoding="async"`, `aspect-ratio` 4/3 y fallback si fallan.

## Administración

Integrada en la pestaña Zoovio Market de Zoovio Admin:

- Productos: publicar, pausar, rechazar, archivar y moderar nombre.
- Categorías y subcategorías: alta, activación y desactivación.
- Marcas: colección aditiva `market_brands`, alta/edición/estado. Una marca inactiva oculta sus productos del catálogo público.
- Vendedores: aprobar/verificar, observar, rechazar y suspender (`suspendido`).
- Inventario: supervisión de stock bajo/agotado y ajustes auditados.
- Pedidos: detalle de subpedidos; devoluciones en `market_returns`; reembolsos existentes de pagos.
- Promociones: alta, vigencia y activación/desactivación.
- Estadísticas calculadas desde el store real.
- Auditoría filtrable de `market_audit_logs`.

Las escrituras de cliente a las colecciones nuevas siguen denegadas. Las mutaciones pasan por Express con ID token y rol admin.

## Seguridad

- Los proveedores no listan inventario, marcas internas, devoluciones ajenas ni estadísticas globales.
- No se exponen datos clínicos de Zoovio Health.
- No se simulan pagos exitosos.
