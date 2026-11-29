# Kolqi: auditoría y plan para terminar (28-11-2026)

## Alcance
Revisión de código web y mobile, typecheck y lint. **No** se hizo `next build`, no se probó la app en ejecución y no se pudo consultar la base de datos real (el conector de Supabase no tiene permiso sobre el proyecto). La auditoría se centró en captura, auth, pagos y datos; préstamos, metas, presupuestos, ZBB y reportes se revisaron solo por encima.

## Estado general
| Verificación | Resultado |
|---|---|
| Typecheck web | 92 errores, ocultos por `ignoreBuildErrors: true` en `next.config.ts` |
| Typecheck mobile | Sin errores |
| Lint web | 758 errores y 127 avisos (709 son `any`) |
| Tests | No hay |
| Git | ~50 archivos modificados o borrados y varias carpetas nuevas sin commit |

## Críticos (seguridad y dinero)
1. **TLS desactivado en producción.** `app/api/ai/scan-receipt/route.ts:3-5` pone `NODE_TLS_REJECT_UNAUTHORIZED="0"` para todo el proceso. También figura la variable en `.env.local`.
2. **Premium gratis para cualquiera.** `lib/server/entitlements.ts` da prioridad a `user_metadata.plan_tier` sobre la tabla `profiles`, y el usuario puede editar su propio metadata.
3. **Posible escalada a ADMIN.** La política `profiles_update_own_or_admin` permite actualizar la fila propia sin proteger `role`, `plan_tier` ni `trial_ends_at`. En el repo no hay trigger ni `REVOKE` que lo impida. Falta confirmarlo en la base real.
4. **Crons abiertos si falta `CRON_SECRET`.** Se compara con `Bearer ${process.env.CRON_SECRET}`; sin la variable, `Bearer undefined` pasa. No está en `.env.example`.
5. **Cobro sin activación.** `app/api/payments/checkout/route.ts` llama `.insert(order).catch()`; el query builder de Supabase no tiene `.catch` (comprobado). Fallaría después de cobrar en Culqi. Hoy ninguna pantalla llama a esta ruta.
6. **Estado SaaS en un archivo local** (`.kolqi-saas-state.json`): en Vercel no persiste.
7. **OAuth de Google:** el `GET` de connect no firma `state` (permite CSRF de vinculación), el callback usa `postMessage(..., '*')` y los tokens se guardan sin cifrar en la aplicación.

## Captura de gastos (el corazón del producto)
| Método | Web | Mobile |
|---|---|---|
| Manual | Sí | Sí |
| Escanear comprobante | Solo en el chat, y no guarda | Sí, con revisión |
| Dictar | Web Speech (según navegador) | No existe |
| Correo bancario | Existe, con fallos | No existe |
| Chat / memoria | Reglas por palabras clave | No existe |

### Correo
- **Conectar Gmail desde la web está roto.** El `POST` de connect siempre firma un `state` con destino `kolqi://`, así que el callback redirige al deep link móvil en vez de cerrar el popup.
- **Datos falsos en cuentas reales.** El asistente de bienvenida manda `allowDemoFallback: true`; se guardan pendientes inventados que, al aprobarlos, crean cuentas y movimientos.
- El escaneo vuelve a ofrecer correos ya aprobados o rechazados, y aprobar no deduplica: **gastos duplicados**.
- `CARD_PAYMENT` se registra como gasto (doble conteo).
- Cron: la deduplicación con `maybeSingle()` falla si ya hay dos copias; ignora rechazados y `autoApply`; solo mira gastos para la categoría.
- Aprobar crea cuentas con saldo 0, que quedan en negativo.
- `gmailConnected` es verdadero aunque solo se haya autorizado Drive.
- El cron corre una vez al día; la landing promete "100% automático".
- `GOOGLE_CLIENT_ID/SECRET` no están en los `.env` locales ni en el ejemplo.
- **Riesgo de producto:** `gmail.readonly` es un scope restringido. Publicarlo exige verificación de Google y evaluación de seguridad. Decidir pronto: verificar, o usar reenvío de correos a una dirección de Kolqi.

### Chat "Kolqi AI" y memoria
- No usa ningún modelo de IA: son `includes()` y regex.
- Las reglas creadas en el chat se guardan en `user_metadata`, pero el resto lee la tabla `memory_rules`: **no se aplican**.
- Si no entiende la regla, inventa "Uber" o "Auto y movilidad".
- Una frase como "gasté en 2025 en comida" puede crear un movimiento. "1,500" se lee mal.
- Registra en la primera cuenta aunque la moneda no coincida.
- La categoría por defecto de lo desconocido es "Apoyo a terceros".
- El análisis suma por mes en UTC y mezcla monedas por comercio.

### Dictado y escáner
- El escáner del chat web pide reescribir los datos y pierde fecha, número de operación y aviso de duplicado.
- Nombres de modelos Gemini distintos en cada archivo (`gemini-2.0-flash` en correo, `3.5/3.8` en escáner). Centralizar y verificar que existan.
- El escáner devuelve el error interno del proveedor al cliente y no limita tamaño ni frecuencia.

## Datos y backend
- El trigger de saldos (`update_account_balance_trigger`) que el código da por hecho **no está en el repo**, y no hay migraciones base. No se puede reconstruir la base.
- La edición, borrado e impacto de saldo no son atómicos.
- La validación de saldo del `POST /api/transactions` no aplica al chat, correo ni cron.
- La columna `transactions.profile_scope` nueva nunca se escribe (va en `tags` y `metadata`).
- Hay respaldos a `user_metadata` "por si no se aplicó la migración": engordan el JWT y crean dos fuentes de verdad. Quitar.
- `savings-goals/account-summary/[id]` usa `params` sin `await`: el endpoint no funciona en Next 16.
- Errores de tipos en la edición de metas (`priority`, `primary_account_id` no existen en el tipo).

## Mobile
- Falta dictado, bandeja de pendientes de correo, memoria, chat y notificaciones push.
- La cola offline **borra** el movimiento ante cualquier 4xx, incluidos 401 y 429: pérdida de datos.
- `TransactionEditorView.tsx` tiene 2396 líneas; `ExpressTransactionSheet.tsx`, 1089.
- Permiso `READ_EXTERNAL_STORAGE` probablemente innecesario.

## Código muerto e incoherencias
- Sin referencias: `components/accounts/credit-card-detail-panel.tsx`, `components/ui/{accordion,checkbox,radio-group,separator,sonner,toggle-group}.tsx`, `hooks/{useCreditCards,useDashboardData,useWindowSize}.ts`, `lib/exchange-rates.ts`, `mobile/index.ts` (verificar este antes de borrar).
- Rutas sin llamadas en web ni mobile: 7 de `/api/analytics/*` (activity-heatmap, age-of-money, balance-trend, budget-rule, daily-volatility, expense-breakdown, monthly-summary), `/api/currencies`, `/api/exchange-rates/convert`, `/api/payments/checkout`.
- Dependencias sin uso: `@dnd-kit/core`, `@dnd-kit/sortable`, `csv-parse`, `react-calendar-heatmap`, `uuid`.
- Bloques grandes comentados en `transaction-service.ts`.
- Nombre "Wilber" como valor por defecto para cualquier usuario (dashboard y chat).
- Parser de correo duplicado entre el escaneo y el cron.

## Plan

### Fase 0: asegurar la base (1 día)
- [x] Commit del trabajo pendiente en una rama.
- [x] Quitar el bypass de TLS; exigir `CRON_SECRET`.
- [x] Plan y rol solo desde tablas escritas por el servidor; migración que bloquee esas columnas (aplicada y probada en la base).
- [ ] Exportar el esquema real (con triggers y RLS) a migraciones y confirmar que la del 27-11 está aplicada.

- [ ] **Rotar la contraseña de la base de datos**: `.env.test` la tenía versionada y sigue en el historial de `origin/main`.
- [ ] Definir `CRON_SECRET` en Vercel.

### Fase 1: corregir datos (2-3 días)
- [x] Servicio único de ingesta para correo y chat (moneda, cuenta, categoría, idempotencia). El registro manual y el escáner siguen usando `POST /api/transactions`.
- [x] OAuth web/mobile, datos demo fuera de cuentas reales, pagos de tarjeta como transferencia o pendientes.
- [x] Memoria en una sola fuente.
- [x] Cola offline: conserva lo rechazado y lo muestra.
- [x] Migraciones `20261127`, `20261128` y `20261129` aplicadas en la base. Falta volver a conectar Gmail.
- [x] Migración `20261130`: 12 tablas con RLS, funciones internas cerradas y movimientos solo en cuentas propias.
- [ ] Los tipos de cambio son compartidos entre usuarios (falta `user_id`).
- [ ] Probar en ejecución: correo real, conexión de Google, chat y cola offline.
- [ ] Pendiente: cuentas creadas desde correo nacen con saldo 0 (quedan en negativo); el flujo móvil de Google no usa PKCE.

### Fase 2: calidad
- [x] Cero errores de tipos y sin `ignoreBuildErrors`.
- [x] Código, rutas y dependencias muertas borradas (se conserva `/api/payments/checkout` para la Fase 5).
- [x] 17 pruebas (`npm test`): parser, ingesta, permisos, cron y OAuth. CI en `.github/workflows/ci.yml`.
- [ ] CI aún no ejecutado en GitHub (falta push).
- [ ] Saldos sin pruebas: el trigger que los calcula no está en el repo.
- [ ] Lint con cientos de errores heredados (mayoría `any`); en CI es informativo.

### Fase 3: captura inteligente
- [x] Modelos en un solo lugar (`lib/ai/gemini.ts`). El de correo (`gemini-2.0-flash`) ya no existía.
- [x] Extracción con salida validada, límites de tamaño y de frecuencia.
- [x] Dictado en web y mobile; escáner en el formulario web.
- [x] Chat con modelo real, confirmación antes de guardar y cifras calculadas desde la base.
- [ ] Probar el micrófono en Chrome y en un teléfono (mobile requiere nueva compilación nativa).
- [ ] Correo: parsers con correos reales anonimizados y sincronización más frecuente.
- [ ] Antes de publicar: avisar en privacidad que texto, audio y fotos van a Google.

### Fase 4: paridad mobile
- [x] Registro en una sola pantalla (dictar, chat, escanear, manual); se eliminan los dos componentes gigantes.
- [x] Chat, gastos por aprobar y memoria nativos; accesos desde Inicio, Dinero y la barra.
- [x] Ajustes sin efecto de pago programado: ahora se aplican en mobile.
- [ ] La web aún ignora "fecha al confirmar" y "confirmar monto".
- [ ] Rediseño visual del resto de pantallas (Tarjetas, Movimientos, presupuestos, metas, préstamos, análisis).
- [ ] Notificaciones push y conectar Gmail desde mobile.
- [ ] Probar en un teléfono con una compilación nueva.

### Fase 5: lanzamiento (3-4 días + verificación de Google)
- [ ] Pagos reales con webhook, límites de uso de IA por plan.
- [ ] Consentimiento, privacidad y borrado de datos de correo; cifrado de tokens.
- [ ] Monitoreo de errores, build EAS y publicación.

Las duraciones son estimaciones gruesas.

## Referencia: Clever (goclever.app)
Según su web: gastos desde notificaciones bancarias y Gmail, gastos atrasados, "gastos hormiga", IA que aprende de correcciones, chat, presupuestos, cuentas, pagos próximos, separación personal/empresa. Precio aproximado: US$5.90 al mes o US$35.90 al año. La lectura de su página no menciona registro manual.
