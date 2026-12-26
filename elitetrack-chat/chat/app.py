"""Rutas HTTP: webhook de Meta, página para vincular el WhatsApp y estado del servicio."""
import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse, PlainTextResponse

from . import config, whatsapp
from .bot import ATRIBUTO, Bot
from .plataforma import ErrorPlataforma, Plataforma
from .store import Store

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("chat")
ANTIGUEDAD_MAXIMA = 3600


def crear(cfg, transporte=None, ahora=None):
    store = Store(cfg.base_datos)
    plataforma, wa = Plataforma(cfg, transporte), whatsapp.Whatsapp(cfg, transporte)
    bot = Bot(cfg, store, plataforma, wa, **({"ahora": ahora} if ahora else {}))
    candados, tareas = {}, set()

    @asynccontextmanager
    async def vida(_):
        yield
        if tareas:
            await asyncio.wait(tareas, timeout=20)
        await plataforma.cerrar()
        await wa.cerrar()

    app = FastAPI(lifespan=vida, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.tareas, app.state.store = tareas, store

    async def procesar(e):
        # Un candado por remitente: sus mensajes se atienden en orden.
        async with candados.setdefault(e.remitente, asyncio.Lock()):
            try:
                r = await bot.atender(e)
                if r:
                    await wa.responder(e, r)
                    store.registrar("respuesta", e.remitente)
            except Exception:
                log.exception("No se respondió el mensaje %s", e.id)

    @app.get("/api/chatbot/webhook")
    async def verificar(request: Request):
        q = request.query_params
        if q.get("hub.mode") == "subscribe" and q.get("hub.verify_token") == cfg.wa_verify:
            return PlainTextResponse(q.get("hub.challenge", ""))
        raise HTTPException(403)

    @app.post("/api/chatbot/webhook")
    async def recibir(request: Request):
        cuerpo = await request.body()
        if not whatsapp.firma_valida(cfg.wa_secret, cuerpo, request.headers.get("X-Hub-Signature-256")):
            raise HTTPException(403)
        mensajes, fallos = whatsapp.leer(json.loads(cuerpo), cfg.wa_phone_id)
        for mensaje_id, detalle in fallos:
            log.warning("Entrega fallida %s: %s", mensaje_id, detalle)
            store.registrar("entrega_fallida", detalle=detalle)
        for e in mensajes:
            if time.time() - e.ts > ANTIGUEDAD_MAXIMA or not store.es_nuevo(e.id):
                continue
            t = asyncio.create_task(procesar(e))
            tareas.add(t)
            t.add_done_callback(tareas.discard)
        return {"ok": True}

    @app.get("/api/chatbot/vincular")
    async def pagina():
        return HTMLResponse(PAGINA, headers={"Cache-Control": "no-store", "X-Frame-Options": "DENY"})

    @app.post("/api/chatbot/codigo")
    async def codigo(request: Request):
        # La cabecera propia impide que otro sitio dispare la petición con la sesión del usuario.
        if request.headers.get("X-Elitetrack") != "1":
            raise HTTPException(403)
        try:
            u = await plataforma.usuario_de_cookie(request.headers.get("cookie"))
        except ErrorPlataforma:
            return JSONResponse({"detail": "La plataforma no responde. Inténtalo en unos minutos."}, 503)
        if not u:
            return JSONResponse({"detail": "Ingresa primero a la plataforma y vuelve a esta página."}, 401)
        if u.get("temporary") or (u.get("attributes") or {}).get(ATRIBUTO) not in (True, "true"):
            return JSONResponse({"detail": "Las consultas por WhatsApp no están activas en tu usuario. "
                                           "Solicítalas al administrador."}, 403)
        return JSONResponse({"codigo": store.crear_codigo(u["id"]), "minutos": 10},
                            headers={"Cache-Control": "no-store"})

    @app.get("/salud")
    async def salud():
        """Solo local: nginx no publica esta ruta."""
        hoy = datetime.now(ZoneInfo(cfg.zona))
        mes = hoy.replace(day=1, hour=0, minute=0, second=0, microsecond=0).timestamp()
        return {"ok": True, "respuestas_mes": store.contar("respuesta", mes),
                "entregas_fallidas_mes": store.contar("entrega_fallida", mes)}

    return app


def principal():
    return crear(config.cargar())


PAGINA = """<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Vincular WhatsApp</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;background:#f1f3f5;color:#101418}
main{background:#fff;max-width:400px;margin:16px;padding:28px;border-radius:12px}h1{font-size:24px;margin:0 0 8px}
button{width:100%;min-height:46px;margin-top:14px;border:0;border-radius:8px;background:#101418;color:#fff;font:600 16px system-ui;cursor:pointer}
#c{font-size:36px;font-weight:700;letter-spacing:3px;margin:18px 0 0}#m{margin:8px 0 0}</style></head><body><main>
<h1>Vincular WhatsApp</h1><p>Genera un código y envíalo al chat de Elitetrack desde el WhatsApp que quieras usar.</p>
<div id="c" aria-live="polite"></div><p id="m" role="status"></p><button id="b">Generar código</button></main><script>
const $=i=>document.getElementById(i);$('b').onclick=async()=>{$('b').disabled=true;$('c').textContent='';$('m').textContent='';
try{const r=await fetch('/api/chatbot/codigo',{method:'POST',headers:{'X-Elitetrack':'1'}}),d=await r.json();
if(r.ok){$('c').textContent=d.codigo.slice(0,4)+' '+d.codigo.slice(4);$('m').textContent='Vence en '+d.minutos+' minutos y sirve una sola vez.'}
else $('m').textContent=d.detail||'No se pudo generar el código.'}catch{$('m').textContent='No hay conexión. Inténtalo de nuevo.'}
$('b').disabled=false}</script></body></html>"""
