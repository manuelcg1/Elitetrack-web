"""Lógica de la conversación. Recibe un mensaje y devuelve una Respuesta, o None para no contestar."""
import logging
import re
import time
import unicodedata
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from .plataforma import ErrorPlataforma, digitos
from .whatsapp import ErrorWhatsapp, Respuesta

log = logging.getLogger("chat")

ATRIBUTO = "whatsappBot"
NUDO = 1.852
FILAS = 5
TIPOS = {
    "speed": "Exceso de velocidad", "geofenceEnter": "Entrada a geocerca", "geofenceExit": "Salida de geocerca",
    "batteryLow": "Batería baja", "powerCut": "Corte de energía", "powerRestored": "Energía restablecida",
    "ignitionOn": "Encendido", "ignitionOff": "Apagado", "stoppedTooLong": "Detención prolongada",
    "deviceMoving": "Movimiento", "hardAcceleration": "Aceleración brusca", "hardBraking": "Frenado brusco",
    "hardCornering": "Giro brusco",
}
MENU = ("Ver opciones", [
    ("ubicacion", "Ubicación", "Última posición y mapa"),
    ("alertas||hoy", "Alertas de hoy", "Resumen por vehículo o de toda la flota"),
    ("alertas||7d", "Alertas de 7 días", "Resumen por vehículo o de toda la flota"),
    ("documentos|todos", "Documentos", "Vencidos y por vencer"),
    ("flota", "Estado de mi flota", "En movimiento, detenidos, sin señal"),
    ("soporte", "Hablar con soporte", "Deja tu consulta a un asesor"),
])
B_MENU = ("menu", "Menú")
PALABRAS = (
    ("ubicacion", r"ubica|donde|posicion"), ("alertas", r"alert|notific"),
    ("documentos", r"docu|venc|soat|revision"), ("flota", r"flota|estado"),
    ("soporte", r"soport|asesor"), ("menu", r"\bmenu\b|\bhola\b|\bbuen[oa]s\b|opciones|ayuda|cancelar"),
)
PLACA = re.compile(r"(?<![A-Z0-9-])(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{3}-?[0-9]{3}(?![A-Z0-9-])")


def plano(texto):
    return "".join(c for c in unicodedata.normalize("NFD", texto) if not unicodedata.combining(c)).upper()


def solo_alnum(texto):
    return re.sub(r"[^A-Z0-9]", "", plano(texto or ""))


def claves(vehiculo):
    """Formas de nombrar un vehículo: su nombre completo y la placa que contenga."""
    nombre = plano(vehiculo["name"])
    return {k for k in [solo_alnum(nombre), *(solo_alnum(p) for p in PLACA.findall(nombre))] if len(k) >= 3}


def nombrados(texto, vehiculos):
    """Vehículos mencionados en el texto, con o sin guion o espacios."""
    t = plano(texto)
    return [v for v in vehiculos if any(
        re.search(r"(?<![A-Z0-9])" + r"[\s\-_.]*".join(k) + r"(?![A-Z0-9])", t) for k in claves(v))]


def plural(n, uno, varios):
    return f"{n} {uno if n == 1 else varios}"


def fecha(iso):
    return datetime.fromisoformat(iso.replace("Z", "+00:00")) if iso else None


def hace(momento, ahora):
    m = max(0, int((ahora - momento).total_seconds() // 60))
    if m < 1:
        return "hace menos de 1 min"
    if m < 60:
        return f"hace {m} min"
    return f"hace {m // 60} h" if m < 1440 else "hace " + plural(m // 1440, "día", "días")


def recorta(lineas, maximo=FILAS):
    extra = len(lineas) - maximo
    return lineas if extra <= 0 else lineas[:maximo] + [f"y {extra} más"]


def enumera(nombres, maximo):
    """Nombres separados por comas, hasta el largo indicado; si no caben, dice cuántos faltan."""
    texto = ""
    for i, n in enumerate(nombres):
        if len(texto) + len(n) + 2 > maximo:
            return f"{texto} y {len(nombres) - i} más"
        texto += (", " if texto else "") + n
    return texto


class Bot:
    def __init__(self, cfg, store, plataforma, whatsapp, ahora=lambda: datetime.now(timezone.utc)):
        self.cfg, self.store, self.plataforma, self.wa, self.ahora = cfg, store, plataforma, whatsapp, ahora
        self.zona = ZoneInfo(cfg.zona)

    def medianoche(self, dias=0):
        hoy = self.ahora().astimezone(self.zona).date() - timedelta(days=dias)
        return datetime(hoy.year, hoy.month, hoy.day, tzinfo=self.zona)

    # ── Identidad ────────────────────────────────────────────
    async def identificar(self, e):
        """(usuario, estado) con estado ok | inactivo | desconocido."""
        usuarios = await self.plataforma.usuarios()
        habilitado = lambda u: (u.get("attributes") or {}).get(ATRIBUTO) in (True, "true")
        if e.telefono:
            mismos = [u for u in usuarios if u.get("phone") and digitos(u["phone"]) == e.telefono]
            elegidos = [u for u in mismos if habilitado(u) and self.vigente(u)]
            if len(elegidos) == 1:
                self.store.vincular(e.remitente, elegidos[0]["id"], e.telefono, "telefono")
                return elegidos[0], "ok"
        else:
            mismos = []
        v = self.store.vinculo(e.remitente)
        if v:
            u = next((u for u in usuarios if u["id"] == v["user_id"]), None)
            # Un vínculo por teléfono deja de valer si ese teléfono ya no es el del usuario.
            if not u or v["origen"] == "telefono" and digitos(u.get("phone")) != v["telefono"]:
                self.store.desvincular(e.remitente)
            elif habilitado(u) and self.vigente(u):
                return u, "ok"
            else:
                return u, "inactivo"
        if mismos and not any(habilitado(u) and self.vigente(u) for u in mismos):
            return mismos[0], "inactivo"
        return None, "desconocido"

    def vigente(self, u):
        vence = fecha(u.get("expirationTime"))
        return not u.get("disabled") and (not vence or vence > self.ahora())

    async def sin_acceso(self, e, estado):
        """Contesta como máximo 3 veces al día a quien no tiene acceso: cada respuesta se cobra."""
        dia, hora = time.time() - 86400, time.time() - 3600
        codigo = re.sub(r"[\s-]", "", e.texto)
        if estado == "desconocido" and re.fullmatch(r"\d{8}", codigo):
            if self.store.contar("codigo_malo", hora, remitente=e.remitente) >= 5:
                return None
            user_id = self.store.usar_codigo(codigo)
            u = next((u for u in await self.plataforma.usuarios() if u["id"] == user_id), None)
            if u and self.vigente(u) and (u.get("attributes") or {}).get(ATRIBUTO) in (True, "true"):
                self.store.vincular(e.remitente, user_id, e.telefono, "codigo")
                self.store.registrar("vinculo", e.remitente, user_id)
                return Respuesta("Listo, tu WhatsApp quedó vinculado a tu usuario.\n\n¿Qué deseas consultar?", lista=MENU)
            self.store.registrar("codigo_malo", e.remitente)
            return Respuesta("Ese código no es válido o ya venció. Genera uno nuevo en la plataforma.")
        if self.store.contar("sin_acceso", dia, remitente=e.remitente) >= 3:
            return None
        self.store.registrar("sin_acceso", e.remitente, detalle=estado)
        if estado == "inactivo":
            return Respuesta("Las consultas por WhatsApp no están activas en tu usuario.\n\n"
                             "Solicítalas al administrador de tu cuenta en Elitetrack.")
        return Respuesta("Hola. No encuentro este WhatsApp en Elitetrack.\n\n"
                         f"Entra a {self.cfg.plataforma_url}/api/chatbot/vincular, genera tu código y escríbelo aquí. "
                         "Vence en 10 minutos.")

    # ── Entrada ──────────────────────────────────────────────
    async def atender(self, e):
        try:
            u, estado = await self.identificar(e)
            if estado != "ok":
                return await self.sin_acceso(e, estado)
            usadas = self.store.contar("consulta", self.medianoche().timestamp(), user_id=u["id"])
            if usadas >= self.cfg.limite_diario:
                self.store.registrar("consulta", e.remitente, u["id"], "limite")
                return Respuesta("Llegaste al límite de consultas de hoy. Continúa en "
                                 f"{self.cfg.plataforma_url}") if usadas == self.cfg.limite_diario else None
            espera = self.store.tomar_espera(e.remitente)
            accion, ids, extra, explicita = self.interpretar(e, espera)
            self.store.registrar("consulta", e.remitente, u["id"], accion)
            try:
                return await self.resolver(e, u, accion, ids, extra, explicita)
            except ErrorPlataforma as err:
                # La sesión guardada pudo caducar (por ejemplo, si Traccar se reinició): un segundo intento.
                log.warning("Reintento: %s", err)
                self.plataforma.olvidar(u["id"])
                return await self.resolver(e, u, accion, ids, extra, explicita)
        except ErrorPlataforma as err:
            log.error("Consulta fallida: %s", err)
            return Respuesta("No pudimos completar tu consulta en este momento. Inténtalo en unos minutos o revisa "
                             f"{self.cfg.plataforma_url}")

    def interpretar(self, e, espera):
        """(acción, ids o None si hay que buscarlos en el texto, periodo, si el mensaje nombra la acción)."""
        if e.accion:
            partes = (e.accion.split("|") + ["", ""])[:3]
            ids = "todos" if partes[1] == "todos" else [int(x) for x in partes[1].split(",") if x.isdigit()]
            return partes[0], ids, partes[2], True
        t = plano(e.texto).lower()
        if not t:
            return "otro", [], "", True
        if espera == "soporte":
            return "menu" if re.fullmatch(r"menu|cancelar", t) else "consulta_soporte", [], "", True
        accion = next((a for a, patron in PALABRAS if re.search(patron, t)), None)
        sin_placas = PLACA.sub("", plano(e.texto)).lower()
        periodo = "7d" if re.search(r"\b7\b|semana", sin_placas) else "hoy" if re.search(r"\bhoy\b", sin_placas) else ""
        esperada, _, anterior = (espera or "").partition("|")
        if not accion and esperada:
            return esperada, None, periodo or anterior, False
        return accion or "texto", None, periodo, True

    async def resolver(self, e, u, accion, ids, periodo, explicita):
        if accion == "menu":
            nombre = (u.get("name") or "").strip()
            return Respuesta((f"Hola, {nombre}. " if nombre else "Hola. ") + "Soy el asistente de Elitetrack.\n\n"
                             "¿Qué deseas consultar? También puedes escribir, por ejemplo: alertas y la placa.", lista=MENU)
        if accion == "otro":
            return Respuesta("Por ahora solo leo texto. Elige una opción de la lista.", lista=MENU)
        if accion == "soporte":
            self.store.esperar(e.remitente, "soporte")
            return Respuesta("Escribe tu consulta en un solo mensaje y se la pasamos a un asesor.\n\n"
                             "Para volver, escribe: menú")
        if accion == "consulta_soporte":
            return await self.soporte(e, u)

        s = await self.plataforma.sesion(u["id"])
        autos = await s.vehiculos()
        if not autos:
            return Respuesta("Tu usuario no tiene vehículos asignados. Consulta con soporte.",
                             botones=[("soporte", "Hablar con soporte"), B_MENU])
        if accion == "mas":
            accion, _, periodo = periodo.partition("~")
            return self.elegir(e, accion, autos, periodo, ids[0] if ids else 0)
        if ids is None:
            elegidos = nombrados(e.texto, autos)
            conocidas = set().union(*(claves(v) for v in autos))
            ajena = next((p for p in PLACA.findall(plano(e.texto)) if solo_alnum(p) not in conocidas), None)
            if ajena:
                return self.lista(f"No encuentro la placa {ajena} entre tus vehículos. "
                                  "Revisa cómo está escrita o elige de la lista.", accion, autos, periodo)
            if accion == "texto" and elegidos:
                accion = "ubicacion"
            if not elegidos and (re.search(r"\btod[oa]s?\b|flota", plano(e.texto).lower())
                                 or explicita and (accion == "documentos" or accion == "alertas" and periodo)):
                elegidos = autos
        elif ids == "todos":
            elegidos = autos
        else:
            elegidos = [v for v in autos if v["id"] in ids]

        if accion == "flota":
            return await self.flota(s, autos)
        if accion == "ubicacion":
            if len(elegidos) == 1:
                return await self.ubicacion(s, elegidos[0])
            return self.elegir(e, accion, autos, periodo)
        if accion == "alertas":
            return await self.alertas(s, elegidos, autos, periodo) if elegidos else self.elegir(e, accion, autos, periodo)
        if accion == "documentos":
            return await self.documentos(s, elegidos, autos) if elegidos else self.elegir(e, accion, autos, periodo)
        return Respuesta("No entendí tu mensaje. Elige una opción de la lista.", lista=MENU)

    # ── Respuestas ───────────────────────────────────────────
    def elegir(self, e, accion, autos, periodo="", desde=0):
        self.store.esperar(e.remitente, f"{accion}|{periodo}")
        if desde:
            return self.lista("Más vehículos. Elige uno o escribe la placa.", accion, autos, periodo, desde)
        return self.lista("¿De qué vehículo? Elige uno o escribe la placa.", accion, autos, periodo)

    def lista(self, texto, accion, autos, periodo="", desde=0):
        """WhatsApp admite 10 filas: el texto nombra todos los vehículos y la última fila lleva a los siguientes."""
        accion = accion if accion in ("ubicacion", "alertas", "documentos") else "ubicacion"
        n, fin = plural(len(autos), "vehículo", "vehículos"), f"|{periodo}" if periodo else ""
        todos = []
        if not desde and accion == "alertas":
            # El periodo se elige en la misma lista: preguntarlo aparte costaría otra respuesta.
            todos = [(f"alertas|todos|{p}", t, n) for p, t in
                     (("hoy", "Todos, hoy"), ("7d", "Todos, últimos 7 días")) if periodo in ("", p)]
        elif not desde and accion == "documentos":
            todos = [("documentos|todos", "Todos mis vehículos", n)]
        restan, caben = autos[desde:], 10 - len(todos)
        hay_mas = len(restan) > caben
        visibles = restan[:caben - 1] if hay_mas else restan
        filas = [(f"{accion}|{v['id']}{fin}", v["name"], self.reporte(v)) for v in visibles]
        if hay_mas:
            sigue = desde + len(visibles)
            filas.append((f"mas|{sigue}|{accion}~{periodo}", "Ver más vehículos", f"Faltan {len(autos) - sigue}"))
            if not desde:
                texto += f"\n\nTus {n}: " + enumera([v["name"] for v in autos], 750)
        return Respuesta(texto, lista=("Elegir vehículo", todos + filas))

    def reporte(self, v):
        m = fecha(v.get("lastUpdate"))
        return ("Reportó " + hace(m, self.ahora())) if m else "Sin reportes"

    def estado(self, v, p):
        if v.get("status") != "online" or not p:
            return "Sin señal"
        mueve = (p.get("attributes") or {}).get("motion")
        return "En movimiento" if (mueve if mueve is not None else p.get("speed", 0) > 1) else "Detenido"

    async def ubicacion(self, s, v):
        p = (await s.posiciones()).get(v["id"])
        botones = [(f"alertas|{v['id']}", "Ver alertas"), (f"documentos|{v['id']}", "Ver documentos"), B_MENU]
        if not p:
            return Respuesta(f"{v['name']} aún no tiene una ubicación registrada.", botones=botones)
        estado, attrs = self.estado(v, p), p.get("attributes") or {}
        lineas = [f"{v['name']}: {estado.lower()}"
                  + (f" a {round(p.get('speed', 0) * NUDO)} km/h" if estado == "En movimiento" else "")]
        if p.get("address"):
            lineas.append(p["address"])
        if estado != "Sin señal" and "ignition" in attrs:
            lineas.append("Motor: " + ("encendido" if attrs["ignition"] else "apagado"))
        momento = fecha(p.get("fixTime"))
        if momento:
            lineas.append(f"Posición de las {momento.astimezone(self.zona):%H:%M del %d/%m/%Y} ({hace(momento, self.ahora())})")
        if estado == "Sin señal":
            lineas += ["", "Es la última posición conocida; puede haber cambiado."]
        lineas += ["", f"Mapa: https://maps.google.com/?q={p['latitude']:.6f},{p['longitude']:.6f}"]
        return Respuesta("\n".join(lineas), botones=botones)

    async def alertas(self, s, elegidos, autos, periodo):
        semana = periodo == "7d"
        if len(elegidos) > self.cfg.max_resumen:
            return Respuesta(f"Son {len(elegidos)} vehículos y puedo resumir hasta {self.cfg.max_resumen} a la vez. "
                             "Escribe, por ejemplo: alertas y las placas.", botones=[B_MENU])
        datos = await s.alertas_de([v["id"] for v in elegidos], self.medianoche(6 if semana else 0), self.ahora())
        todas = [a for lote in datos.values() for a in lote]
        uno = elegidos[0] if len(elegidos) == 1 else None
        titulo = uno["name"] if uno else plural(len(elegidos), "vehículo", "vehículos")
        lineas = [f"{titulo}, {'últimos 7 días' if semana else 'hoy'}: "
                  + (plural(len(todas), "alerta", "alertas") if todas else "sin alertas")]
        tipos = Counter(corta_linea(a.get("alertName") or TIPOS.get(a.get("type"), "Otra")) for a in todas)
        lineas += recorta([f"• {n}: {c}" for n, c in tipos.most_common()], 8)
        maxima = max((a.get("value") or 0 for a in todas if a.get("type") == "speed"), default=0)
        if maxima:
            lineas.append(f"Velocidad máxima: {round(maxima)} km/h")
        if uno and todas:
            ultima = max(fecha(a["eventTime"]) for a in todas).astimezone(self.zona)
            lineas.append("Última alerta: " + ultima.strftime("%d/%m %H:%M" if semana else "%H:%M"))
        if not uno and todas:
            orden = sorted(elegidos, key=lambda v: -len(datos[v["id"]]))
            lineas += ["", "Por vehículo:"] + recorta(
                [f"{v['name']}: {len(datos[v['id']])}" for v in orden if datos[v["id"]]], 8)
        ids = "todos" if len(elegidos) == len(autos) and not uno else ",".join(str(v["id"]) for v in elegidos)
        cambio = ("Ver hoy", "hoy") if semana else ("Últimos 7 días", "7d")
        # WhatsApp admite 256 caracteres en el id de un botón.
        botones = [(f"alertas|{ids}|{cambio[1]}", cambio[0])] if len(ids) < 230 else []
        botones += [(f"ubicacion|{uno['id']}", "Ver ubicación") if uno else (f"alertas||{periodo}", "Elegir vehículo"), B_MENU]
        return Respuesta("\n".join(lineas), botones=botones)

    async def documentos(self, s, elegidos, autos):
        es_cliente, docs = await s.documentos()
        todos = len(elegidos) == len(autos)
        # El personal interno recibe todas las placas: se acota a sus vehículos.
        if not (todos and es_cliente):
            validas = set().union(*(claves(v) for v in elegidos))
            docs = [d for d in docs if solo_alnum(d.get("placa")) in validas]
        uno = elegidos[0] if len(elegidos) == 1 else None
        hoy = self.ahora().astimezone(self.zona).date()
        titulo = "Documentos de " + (uno["name"] if uno else "tu flota" if todos else f"{len(elegidos)} vehículos")

        def linea(d):
            texto = "• " + ("" if uno else f"{d['placa']}, ") + corta_linea(d["tipo_nombre"])
            if not d.get("vencimiento"):
                return texto + ("" if d["situacion"] == "FALTA" else ": no vence")
            vence = date.fromisoformat(d["vencimiento"][:10])
            dias = (vence - hoy).days
            cuando = "" if d["situacion"] == "VIGENTE" else " (hoy)" if dias == 0 else \
                f" (en {plural(dias, 'día', 'días')})" if dias > 0 else f" (hace {plural(-dias, 'día', 'días')})"
            return f"{texto}: {vence:%d/%m/%Y}{cuando}"

        bloques = [titulo]
        grupos = [("VENCIDO", "Vencidos"), ("POR_VENCER", "Por vencer"), ("FALTA", "Falta cargar"), ("VIGENTE", "Vigentes")]
        for clave, nombre in grupos:
            g = sorted((d for d in docs if d["situacion"] == clave), key=lambda d: d.get("vencimiento") or "9999")
            if not g:
                continue
            if clave in ("FALTA", "VIGENTE") and not uno:
                bloques.append(f"{nombre}: {len(g)}")
            else:
                bloques.append("\n".join([f"{nombre} ({len(g)})"] + recorta([linea(d) for d in g])))
        if len(bloques) == 1:
            bloques.append("No hay documentos registrados.")
        return Respuesta("\n\n".join(bloques), botones=[
            (f"ubicacion|{uno['id']}", "Ver ubicación") if uno else ("documentos", "Elegir vehículo"), B_MENU])

    async def flota(self, s, autos):
        pos, grupos = await s.posiciones(), {"En movimiento": [], "Detenido": [], "Sin señal": []}
        for v in autos:
            grupos[self.estado(v, pos.get(v["id"]))].append(corta_linea(v["name"]))
        nombres = {"En movimiento": "En movimiento", "Detenido": "Detenidos", "Sin señal": "Sin señal"}
        bloques = [f"Tu flota ahora: {plural(len(autos), 'vehículo', 'vehículos')}"]
        bloques += [f"{nombres[k]}: {len(g)}" + ("\n" + enumera(g, 280) if g else "") for k, g in grupos.items()]
        return Respuesta("\n\n".join(bloques), botones=[
            ("ubicacion", "Ver ubicación"), ("alertas|todos|hoy", "Alertas de hoy"), B_MENU])

    async def soporte(self, e, u):
        self.store.registrar("soporte", e.remitente, u["id"], e.texto[:1000])
        contacto = e.telefono or digitos(u.get("phone"))
        try:
            await self.wa.avisar_soporte(u.get("name") or u.get("email") or f"Usuario {u['id']}",
                                         "+" + contacto if contacto else "no disponible", e.texto)
        except ErrorWhatsapp as err:
            log.error("No se avisó a soporte: %s", err)
            tel = self.cfg.soporte_telefono
            return Respuesta("No pudimos enviar tu consulta al asesor."
                             + (f" Escríbenos directamente: https://wa.me/{tel}" if tel else " Inténtalo más tarde."),
                             botones=[B_MENU])
        return Respuesta("Enviamos tu consulta a un asesor. Te contactará por WhatsApp desde el número de la empresa.",
                         botones=[B_MENU])


def corta_linea(texto, maximo=40):
    return texto if len(texto) <= maximo else texto[:maximo - 1].rstrip() + "…"
