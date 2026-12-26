"""WhatsApp Cloud API: firma del webhook, lectura de mensajes y envío."""
import hashlib
import hmac
import re
from dataclasses import dataclass, field

import httpx


class ErrorWhatsapp(Exception):
    pass


@dataclass
class Respuesta:
    """Una respuesta del bot: texto con hasta 3 botones, o con una lista de hasta 10 filas."""
    texto: str
    botones: list = field(default_factory=list)  # [(id, título)]
    lista: tuple = None                          # (texto del botón, [(id, título, detalle)])


@dataclass
class Entrante:
    id: str
    ts: int
    telefono: str   # dígitos; vacío si WhatsApp lo oculta
    bsuid: str      # user_id de Meta; puede faltar en formatos antiguos
    nombre: str
    texto: str      # texto escrito; vacío si es otro tipo de mensaje
    accion: str     # id del botón o de la fila elegida

    @property
    def remitente(self):
        return self.bsuid or self.telefono


def firma_valida(secreto, cuerpo: bytes, cabecera):
    esperado = "sha256=" + hmac.new(secreto.encode(), cuerpo, hashlib.sha256).hexdigest()
    return hmac.compare_digest(esperado.encode(), (cabecera or "").encode())


def leer(datos, phone_id):
    """Devuelve (mensajes, fallos de entrega) del número del bot."""
    mensajes, fallos = [], []
    for entrada in datos.get("entry", []):
        for cambio in entrada.get("changes", []):
            v = cambio.get("value", {})
            if cambio.get("field") != "messages" or v.get("metadata", {}).get("phone_number_id") != phone_id:
                continue
            contactos = v.get("contacts") or [{}]
            for m in v.get("messages", []):
                if m.get("type") in ("reaction", "system", "unsupported"):
                    continue
                bsuid = m.get("from_user_id") or ""
                c = next((x for x in contactos if bsuid and x.get("user_id") == bsuid), contactos[0])
                telefono = m.get("from") or ""
                inter = m.get("interactive") or {}
                eleccion = inter.get("button_reply") or inter.get("list_reply") or {}
                e = Entrante(
                    id=m["id"], ts=int(m.get("timestamp") or 0),
                    telefono=telefono if telefono.isdigit() else "",
                    bsuid=bsuid or c.get("user_id") or ("" if telefono.isdigit() else telefono),
                    nombre=(c.get("profile") or {}).get("name") or "",
                    texto=((m.get("text") or {}).get("body") or (m.get("button") or {}).get("text") or "").strip(),
                    accion=eleccion.get("id") or "")
                if e.remitente:
                    mensajes.append(e)
            for s in v.get("statuses", []):
                if s.get("status") == "failed":
                    fallos.append((s.get("id"), "; ".join(
                        f"{x.get('code')} {x.get('title')}" for x in s.get("errors", []))))
    return mensajes, fallos


def corta(texto, maximo):
    return texto if len(texto) <= maximo else texto[:maximo - 1].rstrip() + "…"


def cuerpo(r: Respuesta):
    """Arma el mensaje respetando los límites de WhatsApp."""
    if r.lista:
        boton, filas = r.lista
        return {"type": "interactive", "interactive": {
            "type": "list", "body": {"text": corta(r.texto, 1024)},
            "action": {"button": corta(boton, 20), "sections": [{"title": "Opciones", "rows": [
                {"id": i, "title": corta(t, 24), **({"description": corta(d, 72)} if d else {})}
                for i, t, d in filas[:10]]}]}}}
    if r.botones:
        return {"type": "interactive", "interactive": {
            "type": "button", "body": {"text": corta(r.texto, 1024)},
            "action": {"buttons": [{"type": "reply", "reply": {"id": i, "title": corta(t, 20)}}
                                   for i, t in r.botones[:3]]}}}
    return {"type": "text", "text": {"body": corta(r.texto, 4096), "preview_url": False}}


def parametro(texto, maximo):
    """Los parámetros de plantilla no admiten saltos de línea ni espacios repetidos."""
    return corta(re.sub(r"\s+", " ", texto or "").strip(), maximo) or "-"


class Whatsapp:
    def __init__(self, cfg, transporte=None):
        self.cfg = cfg
        self.http = httpx.AsyncClient(timeout=20, transport=transporte,
                                      headers={"Authorization": f"Bearer {cfg.wa_token}"})

    async def _enviar(self, datos):
        url = f"https://graph.facebook.com/{self.cfg.graph_version}/{self.cfg.wa_phone_id}/messages"
        try:
            r = await self.http.post(url, json={"messaging_product": "whatsapp", **datos})
        except httpx.HTTPError as e:
            raise ErrorWhatsapp(type(e).__name__) from e
        if r.status_code // 100 != 2:
            raise ErrorWhatsapp(f"HTTP {r.status_code}: {r.text[:300]}")

    async def responder(self, entrante: Entrante, r: Respuesta):
        destino = {"to": entrante.telefono} if entrante.telefono else {"recipient": entrante.bsuid}
        await self._enviar({"recipient_type": "individual", **destino, **cuerpo(r)})

    async def avisar_soporte(self, cliente, contacto, consulta):
        if not self.cfg.soporte_telefono:
            raise ErrorWhatsapp("Falta SOPORTE_TELEFONO")
        textos = parametro(cliente, 100), parametro(contacto, 40), parametro(consulta, 500)
        await self._enviar({"to": self.cfg.soporte_telefono, "type": "template", "template": {
            "name": self.cfg.soporte_plantilla, "language": {"code": self.cfg.soporte_idioma},
            "components": [{"type": "body", "parameters": [{"type": "text", "text": t} for t in textos]}]}})

    async def cerrar(self):
        await self.http.aclose()
