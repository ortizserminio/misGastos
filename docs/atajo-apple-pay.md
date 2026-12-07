# Apuntar pagos solos con misGastos

## 1. Para cada persona

1. En Ajustes › Apuntar pagos solos, toca **Copiar mi código**. Guárdalo para instalar los atajos y no lo compartas.
2. Instala **misGastos Cartera** y **misGastos Avisos** desde los enlaces de la pantalla. Cuando iOS pregunte, pega tu código y toca «Añadir atajo».
3. En Atajos › Automatización › «+», crea una automatización **Cartera** para tus tarjetas y otra **Notificación** por cada app bancaria. Elige «Ejecutar inmediatamente» y selecciona el atajo correspondiente.
4. En Ajustes de misGastos, activa **Avisos en este iPhone**. Envía un pago de prueba desde la pantalla y comprueba «Por revisar».

## 2. Para la administradora: crear y compartir los atajos

Se hace una sola vez en la app Atajos de iOS. Los enlaces compartidos no contienen códigos personales; cada persona pega el suyo durante la instalación.

### misGastos Cartera

1. Crea un atajo llamado **misGastos Cartera**. Añade la acción **Texto** con `PEGA-AQUÍ-TU-CÓDIGO`.
2. Añade **Obtener contenido de URL**: URL `https://mis-gastos-virid.vercel.app/api/shortcut`, método **POST** y cabecera `Authorization` con `Bearer ` seguido de la variable **Texto**.
3. En el cuerpo **JSON**, asigna `importe` = Entrada del atajo › Importe, `comercio` = Entrada del atajo › Comercio y `tarjeta` = Entrada del atajo › Tarjeta o pase.
4. En los detalles del atajo, activa que reciba entrada: **Transacciones** o **Cualquiera**. No añadas «Mostrar notificación» ni «Mostrar resultado».

### misGastos Avisos

Crea **misGastos Avisos** con las mismas acciones **Texto** y **Obtener contenido de URL**, URL, método y cabecera. En el cuerpo JSON usa:

| Campo | Valor |
|---|---|
| `origen` | `notificacion` |
| `app` | Entrada del atajo › nombre de la app, si iOS lo ofrece; si no, déjalo vacío |
| `titulo` | Entrada del atajo › Título |
| `subtitulo` | Entrada del atajo › Subtítulo |
| `texto` | Entrada del atajo › Cuerpo |

Si `app` está vacío, el servidor intenta reconocer el banco en el texto. En los detalles del atajo, activa la recepción de entrada y no añadas acciones de notificación o resultado.

### Compartir y publicar

1. En la acción **Texto** de cada atajo, toca **Configurar pregunta de importación** (en Compartir › Opciones o en el «i» del atajo, según iOS). Escribe: «Pega tu código de misGastos».
2. Usa Compartir › **Copiar enlace de iCloud** para obtener cada enlace.
3. En Vercel › Settings › Environment Variables, configura `VITE_ATAJO_CARTERA_URL` y `VITE_ATAJO_AVISOS_URL` en **Production** y **Preview**. Después haz **Redeploy**.

## 3. Referencia técnica

El receptor `POST /api/shortcut` usa `Authorization: Bearer <código>`; también acepta el código sin el prefijo. Para Cartera, `importe` es obligatorio y se admiten `comercio`, `tarjeta`, `banco`, `fecha` e `idEvento`. Para avisos se envían `origen`, `app`, `titulo`, `subtitulo` y `texto`. Los avisos sin movimiento, los pagos rechazados y las órdenes de inversión se ignoran.

La respuesta es **201** al registrar un movimiento; **200** para un duplicado o aviso ignorado; **401** si el código falta o es incorrecto; **409** si un `idEvento` se reutiliza con otro pago; **422** si el JSON o el importe no es válido. Los reintentos con el mismo `idEvento` se deduplican. Si Cartera y el aviso bancario comunican el mismo gasto y el mismo importe dentro de **3 horas**, se apunta una vez. Los movimientos aceptados llegan a «Por revisar».
