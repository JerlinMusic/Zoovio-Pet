# Zoovio Market 1.0 — Fase 4

Integración con el ecosistema Zoovio, crecimiento comercial, logística por proveedor, protección e inteligencia comercial. Todo permanece en módulos lógicos sobre React, Express, Firebase y Gemini. No hay cobros automáticos de suscripciones.

## Capacidades

- Compras recurrentes voluntarias (`market_subscriptions`, `market_replenishment_reminders`): crear, pausar, reanudar, cambiar frecuencia o cancelar. Al vencer, se genera un recordatorio y el propietario confirma para agregar al carrito.
- Zoovio Rewards (`market_rewards`, `market_reward_ledger`): puntos, niveles y canjes calculados solo en servidor.
- Logística por proveedor (`market_shipping_configs`, `market_shipments`, `market_notifications`): Envía, Servientrega, Coordinadora, Inter Rapidísimo y entrega local; guía y transportadora desde el Módulo de Tienda.
- Protección comercial: alertas en `market_trust_alerts` y `market_audit_logs`, con pausar producto, suspender proveedor y resolver alerta en Zoovio Admin.
- Inteligencia comercial: panel admin y métricas aisladas por tienda.
- PetBot IA responde pedidos, envíos, devoluciones, productos y proveedores del propietario autenticado. Nunca diagnostica, prescribe ni expone datos de otros usuarios.
- Desde el perfil de mascota se abre Market con especie/tamaño/etapa, sin enviar datos clínicos de Zoovio Health a proveedores.

## Privacidad

- Escrituras de cliente denegadas. Express verifica el ID token.
- Un proveedor no lee suscripciones, rewards, pedidos ni envíos ajenos.
- Market no recibe alergias, diagnósticos ni medicamentos.

## Pendiente comercial

Los cobros Wompi y cualquier débito recurrente siguen desactivados hasta contar con pasarela verificada y autorizada.
