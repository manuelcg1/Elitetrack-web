"""Acceso a Traccar y a Gestión con los permisos del usuario que pregunta.

La cuenta de servicio solo busca al usuario y abre una sesión a su nombre (GET /api/session/{id}).
Desde ahí, cada consulta sale con la sesión del usuario: es Traccar quien decide qué vehículos ve,
incluidos los que recibe por grupo. No usar /api/devices?userId=, que omite los grupos.
"""
import asyncio
import time
from datetime import timezone

import httpx

DURACION_SESION = 600


class ErrorPlataforma(Exception):
    pass


def digitos(telefono):
    """Solo dígitos y con código de país; un celular peruano de 9 cifras recibe el 51."""
    n = "".join(c for c in str(telefono or "") if c.isdigit())
    if n.startswith("00"):
        n = n[2:]
    return "51" + n if len(n) == 9 and n.startswith("9") else n


class Plataforma:
    def __init__(self, cfg, transporte=None):
        self.cfg = cfg
        self._transporte = transporte
        self._admin = self._cliente(headers={"Authorization": f"Bearer {cfg.traccar_token}"})
        self._sesiones = {}
        self._usuarios = (0, [])

    def _cliente(self, **kw):
        return httpx.AsyncClient(timeout=20, transport=self._transporte, trust_env=False, **kw)

    async def _pedir(self, cliente, url, **kw):
        try:
            r = await cliente.get(url, **kw)
        except httpx.HTTPError as e:
            raise ErrorPlataforma(f"{type(e).__name__} en {httpx.URL(url).path}") from e
        if r.status_code != 200:
            raise ErrorPlataforma(f"HTTP {r.status_code} en {httpx.URL(url).path}")
        return r.json()

    async def usuarios(self):
        hasta, lista = self._usuarios
        if hasta < time.monotonic():
            lista = [u for u in await self._pedir(self._admin, self.cfg.traccar_url + "/api/users")
                     if not u.get("temporary")]
            self._usuarios = (time.monotonic() + 60, lista)
        return lista

    async def usuario_de_cookie(self, cookie):
        """Usuario con sesión abierta en el navegador; None si no hay sesión."""
        async with self._cliente() as c:
            try:
                r = await c.get(self.cfg.traccar_url + "/api/session", headers={"Cookie": cookie or ""})
            except httpx.HTTPError as e:
                raise ErrorPlataforma("Traccar no responde") from e
        if r.status_code == 404:
            return None
        if r.status_code != 200:
            raise ErrorPlataforma(f"HTTP {r.status_code} en /api/session")
        return r.json()

    async def sesion(self, user_id):
        actual = self._sesiones.get(user_id)
        if actual and actual.hasta > time.monotonic():
            return actual
        if actual:
            await actual.cliente.aclose()
        # Cliente nuevo por usuario: las sesiones nunca se mezclan. El token solo va en esta llamada.
        async with self._cliente() as inicio:
            datos = await self._pedir(inicio, f"{self.cfg.traccar_url}/api/session/{user_id}",
                                      headers={"Authorization": f"Bearer {self.cfg.traccar_token}"})
            galleta = "; ".join(f"{c.name}={c.value}" for c in inicio.cookies.jar)
        if datos.get("id") != user_id or not galleta:
            raise ErrorPlataforma("Traccar no abrió la sesión del usuario")
        # Cookie explícita: Traccar y Gestión pueden estar en direcciones distintas o marcarla como segura.
        cliente = self._cliente(headers={"Cookie": galleta})
        s = self._sesiones[user_id] = Sesion(self, cliente, datos)
        return s

    def olvidar(self, user_id):
        self._sesiones.pop(user_id, None)

    async def cerrar(self):
        for s in self._sesiones.values():
            await s.cliente.aclose()
        await self._admin.aclose()


class Sesion:
    def __init__(self, plataforma, cliente, usuario):
        self.p, self.cliente, self.usuario = plataforma, cliente, usuario
        self.hasta = time.monotonic() + DURACION_SESION

    async def _api(self, ruta, **params):
        return await self.p._pedir(self.cliente, self.p.cfg.traccar_url + "/api" + ruta, params=params)

    async def _gestion(self, ruta, **params):
        return await self.p._pedir(self.cliente, self.p.cfg.gestion_url + ruta, params=params)

    async def vehiculos(self):
        lista = [d for d in await self._api("/devices") if not d.get("disabled")]
        return sorted(lista, key=lambda d: (d.get("name") or "").upper())

    async def posiciones(self):
        return {p["deviceId"]: p for p in await self._api("/positions")}

    async def alertas(self, device_id, desde, hasta):
        """Todas las alertas del vehículo en el periodo.

        Traccar aplica el límite antes de filtrar permisos, así que una página corta no indica
        el final: se avanza hasta recibir una vacía.
        """
        iso = lambda d: d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        todas, pagina = [], 500
        for n in range(20):
            lote = await self._api("/alert-events/assigned", deviceId=device_id, dateFrom=iso(desde),
                                   dateTo=iso(hasta), limit=pagina, offset=n * pagina)
            if not lote:
                return todas
            todas += lote
        raise ErrorPlataforma("Demasiadas alertas para resumir")

    async def alertas_de(self, ids, desde, hasta):
        turno = asyncio.Semaphore(6)

        async def una(i):
            async with turno:
                return i, await self.alertas(i, desde, hasta)
        return dict(await asyncio.gather(*(una(i) for i in ids)))

    async def documentos(self):
        """(es_cliente, documentos). Un cliente recibe de la API solo los de sus placas."""
        yo = await self._gestion("/yo")
        items, total = [], None
        while total is None or len(items) < total:
            r = await self._gestion("/documentos", limite=100, desde=len(items))
            total = r["total"]
            if not r["items"]:
                break
            items += r["items"]
        return bool(yo.get("es_cliente")), items
