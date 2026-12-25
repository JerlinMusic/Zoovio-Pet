# Zoovio Market 1.0 — Fase 3

Inteligencia artificial de compras sobre el catálogo oficial (`market_products`), reutilizando la infraestructura Gemini ya existente en `server.ts`.

## Capacidades

- Búsqueda inteligente: el servidor filtra productos publicados y aprobados, interpreta especie, edad, necesidad y presupuesto, y usa Gemini solo con un contexto compacto. Si no hay `GEMINI_API_KEY`, responde con el respaldo determinista.
- Recomendaciones por especie, tamaño/etapa e historial de pedidos del comprador, con marca de compatibilidad por mascota.
- Comparador de 2 a 4 productos: precio, proveedor, stock, especies, beneficios y recomendación.
- Asistente de compras conectado al carrito real.
- PetBot IA recibe sugerencias no intrusivas del catálogo oficial cuando el tutor pregunta por alimentación, higiene, juguetes o accesorios.

## Privacidad y salvaguarda clínica

- Los endpoints de IA de Market exigen ID token de Firebase y rate limiting.
- Nunca se envían ni se exponen alergias, diagnósticos, medicamentos u otros datos clínicos de Zoovio Health.
- Un proveedor no obtiene datos clínicos ni pedidos/carritos de otros actores.
- La IA no diagnostica ni prescribe: el prompt y un filtro determinista bloquean esas solicitudes y derivan al veterinario.

## Optimización de tokens

- Prefiltrado determinista del catálogo.
- Prompt compacto (`id|nombre|marca|proveedor|precio|stock|especies|categoría|descripción corta`).
- Caché en memoria de búsquedas, comparaciones y respuestas del asistente.
- Salida JSON estructurada.

## Fase 4 recomendada

Integración con el ecosistema Zoovio (Health, Connect, reservas) y optimización de rendimiento, siempre sin mezclar datos clínicos con proveedores.
