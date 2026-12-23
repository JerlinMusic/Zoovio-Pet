# Controlled Pilot RC2
No new modules or permissions. Preserve security, stability and fluency.
- Startup: pure veterinary validation split from PDF generation; static manifest rejects jsPDF.
- Account isolation: pending synchronization token, current/hydrated identity checks, disposed subscription fences, scoped cache pruning and permission-confirmed granted-patient snapshots.
- Clinical integrity: existing appointment, duplicate, Kardex and idempotency semantics preserved and regression-tested.
- Diagnostics: no new telemetry or patient data in errors; bounded automatic offline retry, persistent pending queue, explicit status.
- Visual polish: leaf-only hover retained, typography, tabular metrics, alignment, mobile form ergonomics, readable clinical notes, weight selection by unique record, localized values and contextual feedback.
- Release gates: production build, manifest budget, owner/vet log-in and demo smoke, real authenticated role/permission tests, offline/reconnect and account switch, Firebase rules/emulator and CI. Do not claim pilot readiness until all gates are verified; no real patient data used for smoke testing.
