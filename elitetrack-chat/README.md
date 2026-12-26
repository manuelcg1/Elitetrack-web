# elitetrack-chat

Chatbot de consultas por WhatsApp. Servicio aparte (FastAPI, un solo proceso, puerto local 8092): no modifica Traccar ni sus tablas. Guarda lo suyo en SQLite.

## Cómo decide qué puede ver cada usuario
1. Busca al usuario por el teléfono de Traccar. Si no hay uno único, pide un código generado en `/api/chatbot/vincular`.
2. Exige el atributo de usuario `whatsappBot` = `true`, y que la cuenta no esté deshabilitada ni vencida.
3. Abre una sesión de Traccar a nombre de ese usuario y consulta con ella Traccar y Gestión. Los permisos son los del usuario.

El token de servicio puede abrir la sesión de cualquier usuario: trátalo como una contraseña de administrador.

## Probar en local
    python -m venv .venv
    .venv/bin/pip install -r requirements-dev.txt      (Windows: .venv\Scripts\pip)
    .venv/bin/python -m pytest -q

## Instalar en ensayo
El webhook de Meta es uno solo para la app: mientras apunte a ensayo, los mensajes al número real llegan a ensayo. Úsalo solo con usuarios de prueba habilitados.

1. Copiar la carpeta a `/home/elitetrack/elitetrack-chat`, crear `.venv` e instalar `requirements.txt`.
2. En Traccar, crear el usuario `chat@elitetrack.local`: administrador y **sin rol**. Ingresar con él y generar un token en sus preferencias.
3. `cp .env.example .env && chmod 600 .env`, y completar:
   - `WHATSAPP_APP_SECRET`: panel de Meta, app Elitetrack Alertas, Configuración, Básica.
   - `WHATSAPP_VERIFY_TOKEN`: texto propio, por ejemplo el resultado de `openssl rand -hex 24`.
   - `SOPORTE_TELEFONO`: WhatsApp de la empresa, con 51.
   - `BASE_DATOS`: para ensayo, un archivo distinto al de producción.
4. `sudo install -d -o elitetrack -g elitetrack -m 700 /var/lib/elitetrack/chat`
5. Copiar `deploy/elitetrack-chat.service` a `/etc/systemd/system/`, luego `sudo systemctl daemon-reload && sudo systemctl enable --now elitetrack-chat`.
6. Comprobar: `curl -s http://127.0.0.1:8092/salud`
7. Copiar `deploy/nginx-elitetrack-chat.conf` a `/etc/nginx/snippets/elitetrack-chat.conf`, incluirlo en el `server` de app.elitetrack.site, y `sudo nginx -t && sudo systemctl reload nginx`.
8. Meta, WhatsApp, Configuración, Webhook: URL `https://app.elitetrack.site/api/chatbot/webhook`, el token de verificación, y suscribir el campo `messages`.

La página `/api/chatbot/vincular` usa la sesión de app.elitetrack.site: con el bot apuntando a ensayo no reconocerá esa sesión. En ensayo, probar con teléfonos registrados.

## Habilitar a un usuario
En Traccar, editar el usuario: Teléfono `+51...` y atributo `whatsappBot` = `true` (booleano). Se aplica en un minuto.

Requiere en Traccar el cambio de la rama `claude/atributos-protegidos`: sin él, un usuario puede activarse solo (y cambiar su `gestionRol`) por la API.

## Plantilla de soporte
Crear en Meta y esperar su aprobación. Nombre `soporte_consulta`, categoría Utilidad, idioma Spanish (PER):

> Nueva consulta desde el chatbot de Elitetrack. Cliente: {{1}}. WhatsApp: {{2}}. Consulta: {{3}}. Responda al cliente desde el WhatsApp de la empresa.

Mientras no esté aprobada, el bot da al cliente el enlace directo al WhatsApp de la empresa.

## Costos y límites
- Una respuesta por consulta. Tope diario por usuario: `LIMITE_DIARIO_USUARIO`.
- A quien no tiene acceso se le contesta como máximo 3 veces al día.
- `/salud` muestra las respuestas enviadas en el mes. Cada aviso a soporte es, además, una plantilla que se cobra.
