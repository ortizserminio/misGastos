# Un solo atajo «misGastos» para Apple Pay y los avisos del banco

Antes había dos atajos: misGastos Cartera y misGastos Avisos. Ahora hay uno solo, **misGastos**, y lo lanzan dos automatizaciones. El atajo envía siempre todos los datos que recibe y el servidor decide si es un pago con Apple Pay o una notificación del banco.

Además, el atajo coge el código solo. La app lo copia al pulsar **Conectar** y el atajo lo guarda la primera vez que se ejecuta.

Esto se hace una sola vez, tú, para publicar el atajo. Los usuarios solo lo añaden desde la app.

## 1. Crear el atajo

En la app Atajos, crea un atajo nuevo llamado **misGastos** con estas acciones, en este orden.

### Coger el código del portapapeles

1. **Obtener portapapeles**.
2. **Coincidir texto**: «Portapapeles» con el patrón `^[A-Za-z0-9_-]{43}$`.
3. **Si** «Coincidencias» **tiene algún valor**:
   - **Guardar archivo**: «Coincidencias».
   - Desactiva «Preguntar dónde guardar».
   - Ruta: `misGastos/codigo.txt`.
   - Activa «Sobrescribir si el archivo existe».
4. **Fin del Si**.

### Leer el código guardado

5. **Obtener archivo** de la carpeta Atajos.
   - Ruta: `misGastos/codigo.txt`.
   - Desactiva «Error si no se encuentra».
6. **Si** «Archivo» **no tiene ningún valor**:
   - **Mostrar notificación**: «Abre misGastos › Ajustes › Apuntar pagos solos y pulsa Conectar».
   - **Detener este atajo**.
7. **Fin del Si**.

### Enviar el pago

8. **Obtener contenido de URL**.
   - URL: la que aparece en la app, en Ajustes › Apuntar pagos solos › Configurarlo a mano › «URL del receptor». Termina en `/api/shortcut`.
   - Método: **POST**.
   - Cabecera `Authorization`: escribe `Bearer ` (con un espacio al final) y después la variable **Archivo**.
   - Cuerpo de la solicitud: **JSON**, con estos 8 campos de tipo texto:

| Campo | Valor |
|---|---|
| `importe` | Entrada del atajo › Importe |
| `comercio` | Entrada del atajo › Comercio |
| `tarjeta` | Entrada del atajo › Nombre de la tarjeta o pase |
| `banco` | vacío |
| `app` | Entrada del atajo › App |
| `titulo` | Entrada del atajo › Título |
| `subtitulo` | Entrada del atajo › Subtítulo |
| `texto` | Entrada del atajo › Cuerpo |

   Para elegir una propiedad, toca la variable «Entrada del atajo» y cambia el «Tipo». Los campos que no correspondan a ese disparador llegan vacíos, y no pasa nada.

9. **Obtener valor del diccionario**: `aviso`, de «Contenidos de la URL».
10. **Si** «Valor del diccionario» **tiene algún valor**: **Mostrar notificación** con ese valor. **Fin del Si**.
    Este paso es opcional. Si ya tienes activados los avisos de misGastos, puedes quitarlo para que no avise dos veces.

## 2. Ajustes del atajo

En ⓘ › **Privacidad**, deja **Permitir pegar** en **Permitir siempre**. Así iOS no pregunta cada vez que lee el portapapeles.

## 3. Probarlo antes de publicarlo

1. En misGastos, ve a Ajustes › Apuntar pagos solos, pulsa **Conectar** y crea las dos automatizaciones como dice el paso 3 del asistente.
2. Paga algo pequeño con Apple Pay. Debe aparecer en «Por revisar».
3. Espera una notificación de tu banco. También debe llegar, y no duplicarse si es el mismo pago: el servidor junta el pago de Apple Pay con su aviso del banco.

Si un campo sale vacío cuando no debería, revisa la propiedad elegida en la tabla del apartado 1.

## 4. Publicarlo

1. En el atajo, ⓘ › **Compartir** › **Copiar enlace de iCloud**.
2. En Vercel, en el proyecto mis-gastos, añade la variable `VITE_ATAJO_URL` con ese enlace, en Production y Preview.
3. Borra las variables viejas `VITE_ATAJO_CARTERA_URL` y `VITE_ATAJO_AVISOS_URL`.
4. Vuelve a desplegar. Las variables `VITE_` se leen al construir la app.

## 5. Quitar lo viejo

Cuando el nuevo funcione, borra los atajos **misGastos Cartera** y **misGastos Avisos** con sus automatizaciones. Si no, cada pago se enviaría dos veces. El servidor descarta los duplicados del mismo minuto, pero mejor no depender de eso.
