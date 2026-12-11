# Fase 4: configuración de publicación

Aplica, en orden, `20261211120000_shortcut_devices.sql` y `20261211121000_statement_ai_usage.sql` desde `supabase/migrations`. No se aplican automáticamente a la base real.

Variables de Vercel para interpretar extractos con IA: `STATEMENT_AI_PROVIDER` (`gemini` u `openai`), `STATEMENT_AI_KEY` y `STATEMENT_AI_MODEL`. Sin las tres, el endpoint devuelve 503 y la app sigue funcionando con parsers y CSV. La IA local mediante `VITE_STATEMENT_AI_URL` sigue siendo opcional. Foundation Models de Apple queda fuera de una PWA.

El receptor borra `shortcut_events.raw_text` con m»s de 30 días y elimina los `rawText` antiguos que pudieran estar en `user_data` al recibir una petición autenticada. Esta limpieza oportunista no requiere un cron externo. Si no llegan peticiones, el borrado se retrasa hasta la siguiente petición. Los tokens previos conservan su hash y pasan a llamarse »Dispositivo actual».

Antes de compartir un atajo de iCloud, inspecciona el atajo publicado y confirma que pide la URL HTTPS y el token al instalarlo, sin credenciales ni URL de pruebas incrustadas. La plantilla JSON descargable usa marcadores. Las pruebas con 3 a 5 personas, la cuenta de Apple Developer, la compilaci»n nativa con Xcode y la ficha y etiquetas de privacidad de App Store Connect quedan fuera del repositorio PWA y requieren pasos de publicación.
