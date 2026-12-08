# El atajo «misGastos»: una acción y una automatización

Las apps de los bancos avisan de cada pago con tarjeta: en tienda con la tarjeta física, con Apple Pay o por internet. El atajo coge esa notificación y la manda a misGastos. El servidor saca el importe, el comercio y el banco (el nombre de la app que avisa).

No hace falta automatización de Cartera: los pagos con Apple Pay también llegan por el aviso del banco.

## 1. Crear el atajo (lo haces tú una vez)

Crea en Atajos un atajo llamado **misGastos** con **una sola acción**: **Obtener contenido de URL**.

- **URL**: la que aparece en la app, en Ajustes › Apuntar pagos solos › Configurarlo a mano › «URL del receptor». Termina en `/api/shortcut`.
- **Método**: POST.
- **Cabeceras**: `Authorization` con tu código como valor, solo el código. No hace falta escribir `Bearer` delante: el servidor lo acepta igual.
- **Cuerpo de la solicitud**: JSON, con 4 campos de texto:

| Campo | Valor (toca «Entrada del atajo» y elige la propiedad) |
|---|---|
| `app` | App |
| `titulo` | Título |
| `subtitulo` | Subtítulo |
| `texto` | Cuerpo |

Ya está. No hace falta nada más en el atajo.

## 2. Probarlo

1. En misGastos, pulsa **Conectar** en Ajustes › Apuntar pagos solos y pega el código como valor de la cabecera `Authorization`.
2. Crea la automatización como explica el paso 3 del asistente: **Al recibir una notificación de** y elige las apps de tus bancos.
3. Paga algo con la tarjeta. Cuando llegue el aviso del banco, el pago debe aparecer en «Por revisar».

Si no aparece:
- Comprueba que el banco te avisa de las compras. Algunos, como Santander o CaixaBank, hay que activarlo en las notificaciones de su app.
- Comprueba que las notificaciones de esa app están permitidas en Ajustes del iPhone.

## 3. Publicarlo

1. En el atajo, abre ⓘ › **Configurar importación** y añade una pregunta sobre el valor de la cabecera `Authorization`.
   - Texto de la pregunta: «Pega tu código de misGastos».
   - Así, al añadir el atajo, iOS pide el código y cada persona pega el suyo. Lo copia el botón **Conectar** de la app.
2. ⓘ › **Compartir** › **Copiar enlace de iCloud**.
3. En Vercel, pon ese enlace en `VITE_ATAJO_URL`, en Production y Preview, y vuelve a desplegar.
4. Borra las variables `VITE_ATAJO_CARTERA_URL` y `VITE_ATAJO_AVISOS_URL` si siguen ahí.

## 4. Quitar lo viejo

Borra los atajos **misGastos Cartera** y **misGastos Avisos** con sus automatizaciones. Si no, el mismo pago se enviaría dos veces.
