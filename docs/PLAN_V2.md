# Lumio: plan v2 (web y app nativa)

Fuente: tus capturas y observaciones, más una revisión del código y de la base (solo lectura). No se ha cambiado código.

## 1. Cifras que hoy pueden engañar (lo primero)

| # | Hallazgo | Efecto |
|---|---|---|
| 1 | Inicio y Dinero (web) suman solo los **últimos 20 movimientos** (`useTransactions` pagina de 20 y no pide más) | "Gastos del periodo" sale mal en cuanto hay más de 20 |
| 2 | El "% usado" del inicio divide **todo el gasto en soles** entre la suma de **todos los presupuestos** (cualquier moneda o tipo) | Porcentajes falsos |
| 3 | Un préstamo otorgado se registra como **gasto** y uno recibido como **ingreso**; solo presupuestos, ZBB y el chat los excluyen | Gastos e ingresos inflados |
| 4 | En el análisis, ese préstamo además cuenta como **ahorro** ("Pago de Deuda") | Salud financiera falsa |
| 5 | 50/30/20 toma como ahorrado **todo lo no gastado** | Ahorro inflado |
| 6 | La nota de salud da puntos **sin datos** (12 meses de colchón si no hay gastos) | Falso positivo |
| 7 | Inicio y Dinero tratan cualquier moneda distinta de USD **como soles**; otros módulos convierten con tasas de respaldo sin avisar | Totales multimoneda erróneos |
| 8 | Presupuestos se calculan de **dos maneras** (`lib/budgets.ts` y `get-kpis.ts`) | Dos pantallas, dos resultados |
| 9 | Dinero muestra "Pagado S/ 0.00" **fijo** y etiqueta lo sin categoría como "Apoyo a terceros" | Datos inventados |

Los saldos de cuentas sí cuadran con los movimientos en tu base.

### Definiciones únicas (propuesta)
- **Gasto:** egreso ya pagado. No incluye transferencias, préstamos, ajustes de saldo, programados ni aportes a metas.
- **Ingreso:** entrada ya recibida, con las mismas exclusiones.
- **Préstamos y metas:** se muestran aparte, como "Prestado / Debes" y "Apartado".
- **Monedas:** nunca se suman sin conversión; si falta la tasa, se avisa.
- **Sin datos:** se muestra "Aún no hay suficiente información", no una nota.

Un solo módulo en el servidor calcula esto y lo consumen web y app, con pruebas.

### ZBB y 50/30/20
Recomendación: **un solo motor de presupuesto**.
- Presupuesto por categoría: lo principal.
- 50/30/20: una **lectura** de ese mismo gasto, no un cálculo aparte.
- Base cero (ZBB): **modo avanzado opcional**, oculto por defecto. Tienes 2 ciclos creados; se conservan.

## 2. Captura: lo más fácil de la app

- **Barra fija** sobre las pestañas (app y web móvil): micrófono "Dicta un gasto", teclado, escanear y chat.
- **Chat "¿Qué pasó con tu dinero?"**: varios movimientos en un mensaje, lista para revisar, editar cada uno y confirmar todos. Hoy solo entiende uno.
- **Chat que hace cosas**: crear presupuesto, recordatorio, meta, cuenta y regla, siempre con tarjeta de confirmación. Hoy solo registra movimientos y reglas; por eso "crear presupuesto" no hace nada.
- **Accesos de Lumio AI en Inicio**: hoy llevan a la lista del módulo. Deben abrir directamente el formulario.
- **Crear recordatorio**: abrir el registro con "Próximamente" ya elegido (la web ignora ese parámetro).

## 3. Diseño: propio y coherente

- Tomar de la referencia la **estructura** (cabecera de color, tarjetas por moneda, barra de captura), no su aspecto.
- Identidad Lumio: violeta, tipografía Outfit, sin mascota copiada. Los mismos colores, radios e iconos en web y app.
- Un solo buscador por pantalla (en Movimientos hoy hay icono y barra).
- **Ayuda "?"** en cada módulo: texto corto y un espacio para el video.
- App nativa: listas virtualizadas, transiciones y vibración, no una web envuelta.

## 4. Módulos

### Tarjetas y cuentas
- Tarjetas visuales con color por banco, "salió / entró este mes", pestañas Crédito y Débito.
- Formulario con vista previa y color; para crédito: marca, día de pago y de corte, línea, deuda actual y recordatorio (la web ya tiene casi todos los campos; falta el recordatorio y el diseño).
- Agrupar cuentas del mismo banco (la columna ya existe).
- Logos de bancos: usar iniciales y color, salvo que tengas permiso de uso.

### Monedas
- "Habilitar moneda" con buscador; tarjeta por moneda en Inicio, Dinero y Presupuestos. Requiere guardar las monedas activas en el perfil (migración).

### Editar movimiento
Faltan: pasar a transferencia interna, pasar a cuotas, historial de cambios, Personal o Empresa, comercio y notas separados, origen del registro y selección múltiple.

### Memoria
- Hoy solo se aplica a correo y chat, no a registro manual ni escáner, y no se puede editar.
- Mejora: editor "Cuando / Entonces" con vista previa de qué movimientos coinciden, varias condiciones, aplicar a lo pasado, contador de usos, filtros y sugerencias cuando corriges una categoría.

### Manos libres e importación
- Manos libres se puede activar **sin Gmail conectado**. Presentarlo como elección "Automático / Confirmar", habilitado solo con correo conectado.
- El aviso "Importar CSV o Excel" abre en realidad la **importación de correo**; el CSV está escondido en Ajustes y no hay Excel.
- Nueva pantalla Importar: archivo, vista previa, categorías, duplicados y confirmar.

### Conexiones y ajustes
- Pantalla Conexiones: correo, lista de bancos y remitentes propios (hoy solo se eligen en el asistente inicial).
- Ajustes ordenados: Tu mes (día de inicio, moneda), Cuenta, Preferencias (hora del resumen), Organizar, Datos.
- **Eliminar cuenta**: obligatorio para publicar en tiendas.

## 5. Orden y estimación

| Fase | Contenido | Estimación |
|---|---|---|
| A | Cifras correctas: motor único, pruebas, quitar datos fijos | 2-3 días |
| B | Barra de captura, varios movimientos, chat con acciones, accesos | 3-4 días |
| C | Sistema de diseño común, Inicio y Tarjetas (web y app) | 4-5 días |
| D | Editar movimiento, monedas | 3-4 días |
| E | Memoria, manos libres, importar, conexiones, ajustes | 4-5 días |
| F | Resto de pantallas, ayudas "?", pruebas en teléfono | 3-4 días |

Son estimaciones gruesas. Cada fase termina con algo que puedes revisar en pantalla.

## Pendiente de tu lado
- Rotar la contraseña de la base (sigue en el historial de GitHub).
- Definir `CRON_SECRET` en Vercel y desplegar la rama `fase-0-seguridad`.
- Correos bancarios reales con datos tachados, para los lectores.

## Avance
- Hecho: cálculo único (`lib/finance/overview.ts`), reglas aplicadas a análisis y Dinero, Inicio nuevo y barra de captura en web y app, pestañas Inicio / Movimientos / Cuentas / Plan, un solo buscador en Movimientos, recordatorio abre el registro como programado.
- Pendiente de fase A: presupuestos aún se calculan de dos maneras y la conversión con tasas de respaldo sigue sin avisar.
