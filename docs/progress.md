# misGastos — registro

## 14-11-2026 — estándar visual

- Tipografía por función y radios unificados; documentación en `docs/estandar-visual.md` y control con `node scripts/type-check.mjs`.

## 22-09-2026

- Usuario autoriza nueva app misGastos, sin repostajes; prioridad importe/comercio/banco en Atajos.
- Contrato y plan escritos antes de implementación. Proyecto aislado en carpeta nueva, sin editar PracticaMatch. No se crea tarea de Codex nueva: el usuario ha pedido un proyecto.
- Ruling: PWA personal y receptor Node/SQLite separados — permitir captura HTTP desde Atajos sin fingir App Intent nativo — requiere futuro receptor HTTPS para iPhone automático.
- Ruling: banco explícito o asociación tarjeta/banco exacta — Cartera no está comprobada como fuente de campo banco — tarjeta desconocida se rechaza en lugar de inventar institución.
- Agentes backend, frontend y supervisor con áreas de escritura exclusivas; coordinador posee scripts y documentación.
- Verificación de implementación pendiente. No hay publicación ni prueba iPhone.

## Continuación tras límite de agentes

- Los tres agentes alcanzaron límite de uso. Backend dejó implementación, ocho pruebas y reporte; supervisor revisó API y ejecutó comprobación independiente. Frontend dejó dominio, pruebas, modal y atajo, pero faltaban App, estilos y paneles; el coordinador completó esas áreas. Ya no existen escritores concurrentes.
- Ruling: primera persistencia web mediante localStorage versionado y copias validadas — reduce infraestructura de esta entrega pequeña — IndexedDB del diseño original queda pendiente antes de añadir tickets o grandes importaciones. La UI no afirma almacenamiento ilimitado.
- Errores de síntaxis/tipado detectados por build y corregidos; no se consideró completa la app antes de compilar.
- Pruebas iniciales coordinador: API 8/8; web 6/6; build correcto. Navegador: gasto manual 12,50 € guardado y reflejado; receptor aislado puerto 8790 y web 5175 con credencial sintética para integración. Asociación Tarjeta sintética 4321 → Banco violeta de prueba; gasto 17,89 € recibido, repetido sin duplicación, banco visible y persistido tras recarga.
- Revisión independiente de frontend e integración **pendiente por límite del supervisor**; no se sustituye por un aprobado ficticio. Coordinador continúa comprobaciones.

## Verificación final del coordinador

- `node --test apps/api/*.test.mjs`: **8/8**, cero fallos. Advertencia de Node: `node:sqlite` experimental.
- `node docs/reviews/api-independent.mjs`: **PASS**, fecha omitida, asociación eliminada tras primer registro, tarjeta desconocida, conflicto y ausencia de token en respuestas.
- `npm.cmd test` en apps/web: **7/7**, dos archivos. Incluye creación/edición/persistencia, apertura de atajo, precisión de céntimos, separación ingresos/gastos, restauración y deduplicación. Caso categoría `constructor` primero falló; corregido agrupando en un objeto sin prototipo y repetido en verde.
- `npm.cmd run build` en apps/web: TypeScript y Vite correctos; JS 263,82 kB (82,51 kB gzip), CSS 16,05 kB. Service worker generado incluye los dos recursos compilados para uso offline y excluye `/api`.
- Navegador real: formulario de tres pasos, 12,50 € guardados, resumen actualizado. Pantalla de receptor autenticada contra API real en fixture aislada: tarjeta sintética asociada a banco, 17,89 € recibidos, reenvío mismo evento muestra duplicado sin nueva fila, recarga conserva banco y cantidad. Informes calculan el total y el calendario. Vista 390×844 inspeccionada.
- PWA compilada servida temporalmente en 5176; tras precarga y recarga se detuvo el servidor y se confirmó por petición HTTP que no respondía. El navegador volvió a cargar la aplicación y sus cinco movimientos DEMO desde caché. No equivale a verificación Safari/iPhone.
- Se retiró del origen principal 5174 el único movimiento sintético creado allí. Las pruebas del receptor quedaron en `test-results/browser-*`, ignorado por Git; receptor principal sin transacciones de prueba. Servidores de prueba detenidos. App principal disponible en http://127.0.0.1:5174 y API en 8787.
- El intento de consultar procesos por Get-NetTCPConnection/Get-CimInstance fue denegado por permisos; se detuvo la preview mediante su sesión de ejecución, sin escalación.

## Qué queda pendiente

- Elegir y desplegar receptor HTTPS accesible al iPhone; configuración del atajo en el dispositivo y comprobación de campos/ejecución bloqueada. Banco está implementado como campo explícito o asociación exacta de Tarjeta o pase, no como propiedad nativa bancaria inventada.
- Archivo `.shortcut` firmado/App Intent nativo no creados. Guía y plantilla JSON disponibles, receptor real verificado localmente.
- Paridad completa del catálogo: deudas, recurrentes, objetivos, patrimonio, viajes, importador CSV/Excel, hogar, IA/voz/OCR y configuraciones avanzadas. Presupuesto inicial es total mensual, no por categoría; informes no incluyen todas las vistas de referencia.
- Migración de localStorage a IndexedDB para grandes conjuntos/adjuntos y copia unificada del receptor. Edición web de un movimiento sincronizado es local; no modifica el registro original en API.
- Revisión independiente final de frontend/integración no completada debido al límite de uso de los agentes. Sí existen las verificaciones del coordinador indicadas arriba.

## Reverificación al continuar — 22-09-2026

- API: `node --test apps/api/*.test.mjs` — **8/8 pruebas superadas**.
- Frontend: `npm.cmd test` — **7/7 pruebas superadas** en 2 archivos.
- Producción: `npm.cmd run build` — compilación Vite superada; service worker generado con precache de la PWA.
- La vista de `http://127.0.0.1:5174/` sigue abierta para probar el flujo manual en el navegador.
- El alcance pendiente no cambia: para usar el atajo desde un iPhone fuera del ordenador hace falta publicar el receptor HTTPS; la paridad completa con mi€sencial y la revisión independiente del frontend siguen fuera de esta iteración.

## Ajustes e importación de extractos — 23-09-2026 (rama `importar-extractos`)

- Diseño: `docs/superpowers/specs/2026-09-23-ajustes-importacion-design.md`. Plan: `docs/superpowers/plans/2026-09-23-ajustes-importacion.md`.
- Datos v2 con migración automática desde v1: transferencias (`type:'transfer'`, `toAccount`), perfil (nombre, titular, foto) y categorías editables. Las cuentas con saldo inicial calculan su saldo con los movimientos; las transferencias no cuentan como gasto ni ingreso.
- Ajustes rehecho con la estructura de las capturas de referencia (morado). Cabecera de marca solo en la pantalla de inicio. Nueva pantalla de categorías.
- Importación en el navegador (sin envío a servidores): CSV Trade Republic, PDF BBVA «Últimos movimientos», PDF N26 «Extracto», CSV genérico con elección de columnas. Detección de transferencias propias por titular/IBAN/entidad, duplicados por identificador y emparejamiento de las dos mitades de una transferencia (±3 días).
- `npx vitest run`: **34/34**. `npm run build`: correcto; pdfjs se carga aparte solo al importar.
- Prueba local con los extractos reales de la usuaria (no copiados al repositorio): N26 48 movimientos, saldo final 0,20 € igual que el resumen del banco (salientes −1351,99, entrantes +1341,99); BBVA 22 movimientos con saldo inicial deducido; Trade Republic 203 movimientos. Importar TR tras N26 emparejó 6 transferencias sin alterar el saldo de N26; reimportar N26 marcó 48/48 como ya importados.
- Pendiente: login real (fase C, Supabase); verificación en iPhone/Safari; otros formatos PDF de bancos.

## Login con Supabase (fase C) — 23-09-2026 (rama `login-supabase`)

- Diseño `docs/superpowers/specs/2026-09-23-login-supabase-design.md`, plan `docs/superpowers/plans/2026-09-23-login-supabase.md`, puesta en marcha `docs/login-supabase.md`, esquema `supabase/schema.sql`.
- Email + contraseña; registro solo con código de invitación (`/api/signup`); recuperación de contraseña. Datos por usuario en `user_data` con RLS y versión; copia local por usuario, avisos sin conexión y de conflicto; subida inicial de datos del modo local.
- Atajo: token personal por usuario (hash SHA-256 en `shortcut_tokens`); `SHORTCUT_TOKEN` global retirado; la app fusiona sus eventos de `shortcut_events`.
- Pruebas: Vitest **45/45**, API Vercel `node --test apps/web/api/_api.test.mjs` **7/7**, build correcto. Pantallas de login revisadas en navegador (390 px) con un Supabase ficticio.
- Pendiente de la usuaria: ejecutar SQL, crear código, desactivar registro público, URLs de redirección y variables `VITE_SUPABASE_*` en Vercel. Sin ellas la app muestra «Falta configuración»: no pasar a `main` antes.
- No verificado aún contra el Supabase real ni en iPhone.

## Presupuestos reales — 2026-10-01 (en curso)

- Usuario aprobó diseño y plan, pidió mantener la entrada desde Gastos y la estética actual. Rama `codex/presupuestos-reales`; sin publicación ni conexión de cuentas.
- Ruling: trabajar en la carpeta actual de misGastos (repositorio anidado) porque el proyecto no estaba en el workspace abierto y la escritura requiere escalación; la rama se creó tras descubrir que el repositorio propio estaba en `main`. No se ha movido ni copiado el proyecto.
- Baseline antes de cambios: web `npm.cmd test` 51 pasadas, 1 suite sin cargar por `pdfjs-dist` ausente; API `node --test apps/api/*.test.mjs` 8/8. `npm.cmd ci --offline --no-audit --no-fund` restauró 122 paquetes desde caché.
- Agente modelo: Data v3, migración, cálculos y 9/9 pruebas dirigidas, build correcto. Supervisor detectó tres fallos reproducibles (categoría `constructor`, renombrado a sí misma y partida no recurrente clonada); corrección encargada. Estado de revisión: NO SUPERADA hasta relectura.
- Agente interfaz: en curso; owns App.tsx y budget-ui. Coordinador actualizó prueba heredada `domain.test.ts` para versión 3. Próximo paso: integrar, ejecutar suite completa y navegador sintético, revisar con supervisor.

## Presupuestos reales — cierre de implementación 2026-10-01

- Implementados en `codex/presupuestos-reales`: datos v3 con migración v1/v2, planes mensuales, ingresos manuales o por partidas (recurrentes o puntuales), gasto previsto, límites por categoría, mensualización de recurrentes, deudas, objetivos de ahorro, histórico con instantánea del ahorro previsto y resumen del gasto real procedente solo de movimientos.
- Entrada «Mis presupuestos» desde Gastos. En móvil, las cuatro tarjetas del plan se muestran en una matriz 2×2. Recorrido sintético local a 390×844: tarjetas en dos columnas (x=20 y 192) y dos filas (y=276 y 479), sin desbordamiento horizontal.
- Navegador con datos sintéticos en origen aislado 5178: guardados ingreso manual 1800 €, gasto previsto 700 €, límite Alimentación 250 €, recurrente anual 120 € mostrado como 10 €/mes y deuda de 50 €. Tras reiniciar el servidor, la tarjeta de inicio conservó los 700 € disponibles. La pantalla de objetivos se abrió; el alta con campo de fecha no se completó en el recorrido automatizado por el control de fecha del navegador. El flujo sí tiene pruebas de componente y de modelo.
- Fallos P1/P2 de la revisión independiente corregidos. El supervisor documentó el cierre y dictamen **REVISIÓN SUPERADA** en `docs/reviews/budgets-2026-10-01.md`; distinguió su verificación del recorrido del coordinador.
- Verificación final del coordinador: `npm.cmd test` en apps/web **88/88**; `npm.cmd run build` **PASS** (TypeScript, Vite y 5 recursos PWA); `node --test apps/api/*.test.mjs` **8/8**. El supervisor repitió los tres comandos y una reproducción Node del histórico; resultados coincidentes.
- No se conectaron cuentas, no se publicaron cambios ni se hicieron pagos o movimientos reales. El commit y la subida remota se registran después de esta verificación.

## Integración para subida a Vercel — 2026-10-01

- Commit de presupuestos: `2642124` en `codex/presupuestos-reales`. La rama se integró con `origin/main` en `7067c45`, que contiene la pantalla compacta de gastos del atajo por revisar. Los conflictos de `App.tsx` y `domain.ts` se resolvieron conservando ambos flujos y los campos `pending`/`skipBalance` en datos v3.
- Prueba nueva de migración: una copia v2 con presupuesto anterior y gasto del atajo pendiente pasa a v3 sin perder `pending`, `skipBalance` ni el importe previsto; también supera un segundo ciclo de copia/restauración.
- Resultado combinado: `npm.cmd run test:web` **91/91**, `npm.cmd run test:api` **8/8**, `npm.cmd run test:vercel` **10/10** y `npm.cmd run build` **PASS** (TypeScript, Vite y caché PWA). La subida remota y el estado de Vercel se registrarán aparte cuando se verifiquen.

## Subida de presupuestos — 2026-10-01

- Rama `codex/presupuestos-reales` subida a GitHub con commit de integración `49a19bc`; solicitud de cambio [#3](https://github.com/ortizserminio/misGastos/pull/3) abierta contra `main`, estado `CLEAN`.
- GitHub muestra el check `Vercel` en `SUCCESS` y el comentario de Vercel indica `Ready` para la [vista previa](https://mis-gastos-git-codex-presupuestos-reales-e24developer.vercel.app). La petición HTTP directa desde este entorno agotó el tiempo de conexión; la verificación de disponibilidad se basa en el estado reportado por Vercel/GitHub, no en un recorrido manual de la URL externa.
- Este despliegue es de vista previa de la rama. Producción requiere fusionar la solicitud con `main`; no se ha hecho esa fusión.

## Aportaciones manuales a inversiones — 2026-10-02

- En «+ → Inversiones» se elige una cuenta de origen, importe y un activo nuevo o existente. La operación se guarda como traspaso vinculado al activo: reduce el saldo de la cuenta y aumenta el invertido, sin entrar en los gastos del mes.
- Si hay una compra importada con la misma cuenta, activo, fecha e importe, la operación se vincula a ella y no se descuenta dos veces. Al actualizar la valoración de una inversión se registran las aportaciones ya incluidas para no duplicarlas.
- Borrar una inversión elimina sus aportaciones manuales y desvincula las importadas; cambiar el tipo de una inversión con aportaciones vinculadas se bloquea para evitar inconsistencias. Las copias validan que cada aportación apunte a un activo existente.
- Las pruebas de modelo y de interfaz cubren alta, aportaciones repetidas, valoración, importación, borrado y bloqueo de conversión de tipo con aportaciones vinculadas. Verificación del coordinador: `npm.cmd test` en apps/web **96/96**; `node --test apps/api/*.test.mjs` **8/8**; `npm.cmd run test:vercel` **10/10**; `npm.cmd run build` **PASS**. Una compilación adicional con URL y clave pública sintéticas confirmó que el flujo se incluye en el bundle cuando la configuración de Supabase está presente. La compilación sin variables solo incluye la pantalla «Falta configuración», como antes.
- La rama sigue siendo vista previa de la PR #3; esta sección no implica despliegue en producción ni comprobación en Safari/iPhone.
## Rediseño visual — Fase 4 (2026-11-12)

- 4.2: colores CSS agrupados en tokens semánticos; eliminado el script de tokenización heredada. Se omitieron las capturas comparativas porque Playwright no está instalado, según la tarea.
- 4.3: temas Violeta adulto, Cobalto y Pizarra y menta, con persistencia local y comprobación AA mediante scripts/contrast-check.mjs.
- 4.4: Instrument Sans variable autoalojada, escala tipográfica y cifras tabulares; fuente incluida en la caché PWA.
- 4.5: saldo principal, sombra de las tarjetas, radios, filas de movimientos y preferencia de movimiento reducido.
- Para cambiar el tema: Ajustes → Apariencia → elegir uno de los tres. La elección queda guardada en este navegador.
- Violeta adulto es el tema por defecto; manifest.webmanifest, index.html, icon.svg y README reflejan los tres temas permanentes.

- Los tres temas quedan permanentes en Ajustes → Apariencia; la pantalla de carga, el color del sistema y la gráfica de Patrimonio siguen el tema elegido.
- Se separaron los bordes decorativos de los bordes de controles para conservar el contraste de los elementos interactivos.

## Inicio compacto en móvil — 2026-11-12

- Se redujeron la cabecera, el selector de mes, el donut y los espacios entre tarjetas solo en el inicio móvil. Entradas, presupuestos y patrimonio ocupan filas más compactas, conservando los textos del JSX y áreas táctiles de al menos 44 px.
- `scripts/home-height.mjs` estima la altura de cabecera a Patrimonio frente al viewport de 390 × 844 y la barra inferior, con y sin «Gastos por revisar». La posición real y los saltos de línea aún deben confirmarse en un iPhone instalado a pantalla completa.

- Ajuste posterior: cabecera y tarjetas más amplias, texto secundario de Entradas visible y donut adaptable a `100dvh` con respaldo `100vh`. El cálculo de altura comprueba 390 × 844 y 390 × 750, dejando Patrimonio entre 4 y 24 px sobre el menú, salvo cuando el donut alcanza su mínimo de 180 px. La posición real sigue pendiente de comprobación en Safari/iPhone.

## Ajustes de inicio y fechas en iPhone — 2026-11-12

- Las filas de Entradas, Mis presupuestos y Patrimonio miden 88 px, con iconos de 44 px, textos más grandes y truncamiento. El donut usa las alturas declaradas en CSS y `scripts/home-height.mjs` las lee para comprobar 390 × 844 y 390 × 750. En 750 px el donut alcanza el mínimo y el contenido necesita desplazamiento vertical.
- El editor de activos y la importación usan `DateField`; las hojas y modales limitan el desplazamiento horizontal. Se añadió una prueba de edición y guardado de la fecha de una Cuenta.
- Falta confirmar el resultado visual y el desplazamiento vertical en el iPhone instalado.

## Desglose de entradas — 2026-11-14

- La tarjeta «Entradas del mes» abre una pantalla con el mismo total mensual, agrupado por origen o cuenta. Los orígenes se unifican sin distinguir acentos, mayúsculas ni espacios y usan las reglas de nombres de comercio.
- Cada grupo muestra importe, número de entradas y proporción; se pueden desplegar sus movimientos para editarlos o eliminarlos. El estado vacío permite abrir un nuevo ingreso.

## Correcciones de Entradas y escala móvil — 2026-11-14

- Los orígenes se agrupan por el nombre resuelto por las reglas del usuario. Al editar, el tipo original del movimiento prevalece sobre `initialType`.
- La tarjeta del inicio conserva el importe en su nombre accesible. Entradas muestra porcentaje textual, comparación con el mes anterior, estado vacío según el mes y paneles asociados a sus botones. El cambio de mes cierra el grupo abierto.
- Se reutilizan los controles segmentados y el patrón de regreso existentes; las filas por origen muestran fecha y categoría en lugar de repetir el origen.
- Se eliminó el zoom móvil global y se ajustaron los tamaños base y las zonas táctiles. El cálculo de portada da 12 px de aire a 390 × 844; a 390 × 750 requiere desplazamiento vertical.
- Pasaron `npm run test:web` (111 pruebas), `npm run test:vercel` (10), compilación web, contraste, altura y detector Impeccable (0 hallazgos en código fuente).

## Icono de inicio en iPhone — 2026-11-15

- El monedero blanco sobre Violeta adulto sustituye la M en los iconos SVG y PNG de la app. El PNG de Apple tiene fondo cuadrado completo para que iOS aplique sus propias esquinas.
- Para ver el icono nuevo en el iPhone, hay que borrar el acceso de la pantalla de inicio y volver a añadirlo desde Safari; iOS guarda el icono antiguo.

## Chat con IA (gratuita) — 2026-11-15

- La pestaña Chat responde con IA mediante `POST /api/chat` (`apps/web/api/chat.mjs`). El servidor valida la sesión de Supabase, carga `user_data` y deja que el modelo use cuatro herramientas de solo lectura (`_finance.mjs`): `resumen_periodo`, `buscar_movimientos`, `comparar_meses` y `saldos_cuentas`. Al modelo solo le llegan sus resultados y los nombres de categorías y cuentas; nunca el IBAN, las notas ni el perfil.
- Proveedor: Google Gemini, nivel gratuito, por su API compatible con OpenAI (`_ai.mjs`). Se cambia sin tocar código con `AI_BASE_URL`, `AI_MODEL` y `AI_API_KEY` (o `GEMINI_API_KEY`). Modelo por defecto: `gemini-3.5-flash-lite` con el razonamiento al mínimo (rápido); si está saturado o sin cuota, `gemini-3.8-flash` con razonamiento bajo. Cada pregunta lleva ya calculado el resumen del mes actual y del anterior (totales y gasto por categoría), así que las preguntas sencillas se responden sin herramientas. En el nivel gratuito, Google puede usar el contenido para mejorar sus productos; la pantalla lo avisa.
- Límite de 30 preguntas por usuario y día (`chat_usage` y `bump_chat_usage` en `supabase/schema.sql`).
- Sin clave configurada, el servidor responde 503 y la app muestra el asistente local por reglas de antes.
- Activación (manual): 1) crear una clave gratuita en Google AI Studio; 2) añadir `GEMINI_API_KEY` en Vercel → Settings → Environment Variables (Production y Preview); 3) ejecutar en el SQL Editor de Supabase el bloque «Chat con IA» del final de `supabase/schema.sql`.
2026-12-07: Portada Inicio rediseñada con tema Pino, fuente del sistema, movimientos agrupados, acciones rápidas, menú Más y barra flotante de cinco pestañas con Konsta.
Konsta carga `konsta/react/theme.css` junto a las capas theme/utilities de Tailwind; se omite preflight para conservar el CSS de las demás pantallas. Pasan pruebas web, Vercel, compilación y comprobaciones de contraste, tipografía y altura.
La revisión visual en navegador queda pendiente: el host del navegador de esta sesión no está disponible.

## Web Push (2026-12-07)

Configura en Vercel `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` (formato `mailto:correo@dominio.com`). Genera el par con `npx web-push generate-vapid-keys`; no guardes las claves en el repositorio. Aplica por separado el bloque `push_subscriptions` de `supabase/schema.sql`.
2026-12-07: Inicio recupera la revisión condicional, muestra cuatro acciones y abre Añadir en una hoja; Patrimonio ocupa una pestaña.
Presupuesto, Gastos fijos y Ahorro usan tarjetas y listas agrupadas; el chat se alinea con la barra flotante.
Pino adapta sus superficies y contraste al modo oscuro; pasan 131 pruebas web, 35 de Vercel, compilación y contraste.
