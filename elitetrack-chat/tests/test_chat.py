import asyncio
import hashlib
import hmac
import json
import time
from datetime import datetime, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

from chat.app import crear
from chat.bot import nombrados
from chat.config import Config
from chat.plataforma import digitos

AHORA = datetime(2026, 12, 25, 22, 17, tzinfo=timezone.utc)  # 17:17 en Lima
PID = "111"


def usuario(i, nombre, tel, bot=True, **k):
    return {"id": i, "name": nombre, "phone": tel, "attributes": {"whatsappBot": bot}, **k}


def auto(i, nombre, estado="online", **k):
    return {"id": i, "name": nombre, "status": estado, "lastUpdate": "2026-12-25T22:16:00.000+00:00", **k}


class Mundo:
    """Traccar, Gestión y Meta simulados. Traccar responde según la cookie, como el real."""

    def __init__(self):
        self.usuarios = [usuario(1, "Carlos", "+51 900 000 001"), usuario(2, "Ana", "900000002"),
                         usuario(3, "Luis", "+51900000003", bot=False)]
        self.autos = {1: [auto(10, "ABC-123"), auto(11, "BKL-407"), auto(12, "F4X-962", "offline")],
                      2: [auto(20, "XYZ-999")], 3: []}
        self.alertas = {10: [("speed", "Exceso 90", 104, "20:42"), ("speed", "Exceso 90", 95, "15:00"),
                             ("powerCut", "Corte de energía", 0, "14:00")],
                        11: [("geofenceExit", "Salida de base", 0, "18:10")]}
        self.docs = [doc("BKL-407", "SOAT", "2026-12-20", "VENCIDO"), doc("ABC-123", "SOAT", "2027-01-08", "POR_VENCER"),
                     doc("ABC-123", "Revisión técnica", "2027-06-14", "VIGENTE"), doc("F4X-962", "SOAT", None, "FALTA")]
        self.es_cliente, self.enviados, self.falla_plantilla, self.caido = True, [], False, False
        self.serie = 0
        self.pedidos = []

    def __call__(self, r):
        ruta, q = r.url.path, r.url.params
        self.pedidos.append(r)
        if r.url.host == "graph.facebook.com":
            d = json.loads(r.content)
            if d["type"] == "template" and self.falla_plantilla:
                return httpx.Response(400, json={"error": "x"})
            self.enviados.append(d)
            return httpx.Response(200, json={})
        if self.caido:
            return httpx.Response(502)
        if ruta == "/api/users":
            assert r.headers["authorization"] == "Bearer admin"
            return httpx.Response(200, json=self.usuarios)
        if ruta.startswith("/api/session/"):
            uid = int(ruta.split("/")[-1])
            return httpx.Response(200, json={"id": uid}, headers={"set-cookie": f"JSESSIONID=s{uid}; Path=/; Secure"})
        galleta = r.headers.get("cookie", "")
        if ruta == "/api/session":
            u = next((u for u in self.usuarios if f"s{u['id']}" in galleta), None)
            return httpx.Response(200, json=u) if u else httpx.Response(404)
        assert "authorization" not in r.headers, "la consulta debe ir como el usuario, no como administrador"
        uid = int(galleta.split("JSESSIONID=s")[1].split(";")[0])
        if self.serie:
            self.serie -= 1
            return httpx.Response(401)
        ids = [a["id"] for a in self.autos[uid]]
        if ruta == "/api/devices":
            return httpx.Response(200, json=self.autos[uid])
        if ruta == "/api/positions":
            return httpx.Response(200, json=[{
                "deviceId": i, "latitude": -12.0480, "longitude": -77.1002, "speed": 33.5 if i == 10 else 0,
                "fixTime": "2026-12-25T22:16:00.000+00:00", "address": "Av. Argentina, Callao",
                "attributes": {"motion": i == 10, "ignition": i == 10}} for i in ids])
        if ruta == "/api/alert-events/assigned":
            i = int(q["deviceId"])
            assert i in ids
            desde = q["dateFrom"]
            self.desde = desde
            filas = [{"type": t, "alertName": n, "value": v, "eventTime": f"2026-12-25T{h}:00.000+00:00"}
                     for t, n, v, h in self.alertas.get(i, [])]
            # Página corta: Traccar filtra después de aplicar el límite.
            o = int(q["offset"]) // 500
            return httpx.Response(200, json=filas[o * 2:o * 2 + 2])
        if ruta == "/gestion/api/yo":
            return httpx.Response(200, json={"es_cliente": self.es_cliente})
        if ruta == "/gestion/api/documentos":
            d = int(q["desde"])
            return httpx.Response(200, json={"total": len(self.docs), "items": self.docs[d:d + 2]})
        raise AssertionError(ruta)


def doc(placa, tipo, vence, situacion):
    return {"placa": placa, "tipo_nombre": tipo, "vencimiento": vence, "situacion": situacion}


class Chat:
    def __init__(self, tmp, **k):
        self.m, self.n = Mundo(), 0
        self.cfg = Config("http://traccar", "admin", "http://gestion/gestion/api", "t", PID, "secreto", "verifica",
                          soporte_telefono="51900000099", base_datos=str(tmp / "c.db"), **k)
        self.app = crear(self.cfg, httpx.MockTransport(self.m), lambda: AHORA)
        self.http = TestClient(self.app)

    def crudo(self, datos, firma=None):
        c = json.dumps(datos).encode()
        firma = firma or "sha256=" + hmac.new(b"secreto", c, hashlib.sha256).hexdigest()
        return self.http.post("/api/chatbot/webhook", content=c, headers={"X-Hub-Signature-256": firma})

    def manda(self, texto=None, accion=None, tel="51900000001", bsuid=None, mid=None, tipo=None, ts=None):
        self.n += 1
        m = {"id": mid or f"w{self.n}", "timestamp": str(int(ts or time.time())), "type": tipo or "text"}
        contacto = {"profile": {"name": "x"}}
        if tel:
            m["from"] = contacto["wa_id"] = tel
        if bsuid:
            m["from_user_id"] = contacto["user_id"] = bsuid
        if accion:
            m.update(type="interactive", interactive={"button_reply": {"id": accion, "title": "x"}})
        elif texto is not None:
            m["text"] = {"body": texto}
        antes = len(self.m.enviados)
        r = self.crudo({"entry": [{"changes": [{"field": "messages", "value": {
            "metadata": {"phone_number_id": PID}, "contacts": [contacto], "messages": [m]}}]}]})
        assert r.status_code == 200
        for _ in range(200):
            if not self.app.state.tareas:
                break
            self.http.portal.call(asyncio.sleep, 0.01)
        assert not self.app.state.tareas
        return self.m.enviados[antes:]

    def dice(self, *a, **k):
        r = self.manda(*a, **k)
        assert len(r) == 1, "cada consulta debe costar una sola respuesta"
        return texto(r[0])


def texto(d):
    return d["text"]["body"] if d["type"] == "text" else d["interactive"]["body"]["text"]


def filas(d):
    return d["interactive"]["action"]["sections"][0]["rows"]


@pytest.fixture
def chat(tmp_path):
    c = Chat(tmp_path)
    with c.http:
        yield c


def test_verificacion_y_firma(chat):
    p = {"hub.mode": "subscribe", "hub.verify_token": "verifica", "hub.challenge": "42"}
    assert chat.http.get("/api/chatbot/webhook", params=p).text == "42"
    assert chat.http.get("/api/chatbot/webhook", params={**p, "hub.verify_token": "no"}).status_code == 403
    assert chat.crudo({"entry": []}, "sha256=mala").status_code == 403


def test_menu_y_ubicacion(chat):
    r = chat.manda("Hola")[0]
    assert "Hola, Carlos" in texto(r) and len(filas(r)) == 6
    t = chat.dice("¿dónde está abc123?")
    assert "ABC-123: en movimiento a 62 km/h" in t and "https://maps.google.com/?q=-12.048000,-77.100200" in t
    assert "17:16 del 25/12/2026 (hace 1 min)" in t
    assert "sin señal" in chat.dice("ubicación F4X 962") and "última posición conocida" in chat.dice("F4X-962")


def test_elegir_y_luego_escribir_placa(chat):
    assert "¿De qué vehículo?" in chat.dice("ubicacion")
    assert "BKL-407: detenido" in chat.dice("BKL-407")
    chat.dice(accion="alertas")
    assert "BKL-407, hoy: 1 alerta" in chat.dice("bkl407")


def test_alertas(chat):
    t = chat.dice("alertas ABC-123")
    assert "ABC-123, hoy: 3 alertas" in t and "Exceso 90: 2" in t
    assert "Velocidad máxima: 104 km/h" in t and "Última alerta: 15:42" in t
    assert chat.m.desde == "2026-12-25T05:00:00Z"
    t = chat.dice("alertas ABC-123 y BKL-407")
    assert "2 vehículos, hoy: 4 alertas" in t and "ABC-123: 3\nBKL-407: 1" in t
    assert "3 vehículos, últimos 7 días" in chat.dice("alertas de todos, 7 días")
    assert chat.m.desde == "2026-12-19T05:00:00Z"
    assert "sin alertas" in chat.dice("alertas F4X-962")


def test_periodo_de_alertas(chat):
    ids = lambda r: [f["id"] for f in filas(r)]
    assert ids(chat.manda("alertas")[0])[:3] == ["alertas|todos|hoy", "alertas|todos|7d", "alertas|10"]
    assert ids(chat.manda(accion="alertas||7d")[0])[:2] == ["alertas|todos|7d", "alertas|10|7d"]
    assert "ABC-123, últimos 7 días" in chat.dice("ABC-123")
    chat.dice(accion="alertas||7d")
    assert "No entendí" not in chat.dice("cualquiera") and chat.m.enviados[-1]["interactive"]["type"] == "list"
    chat.dice(accion="alertas||hoy")
    assert "ABC-123, hoy" in chat.dice("ABC-123")
    assert "3 vehículos, hoy" in chat.dice(accion="alertas|todos|hoy")
    assert "3 vehículos, hoy" in chat.dice("alertas de hoy")
    assert "ABC-123, últimos 7 días" in chat.dice(accion="alertas|10|7d")


def test_documentos(chat):
    t = chat.dice("documentos")
    assert "BKL-407, SOAT: 20/12/2026 (hace 5 días)" in t and "ABC-123, SOAT: 08/01/2027 (en 14 días)" in t
    assert "Falta cargar: 1" in t and "Vigentes: 1" in t
    t = chat.dice("soat ABC-123")
    assert "BKL" not in t and "Revisión técnica: 14/06/2027" in t


def test_documentos_de_personal_interno_se_acotan(chat):
    chat.m.es_cliente = False
    chat.m.docs.append(doc("XYZ-999", "SOAT", "2026-12-01", "VENCIDO"))
    assert "XYZ" not in chat.dice("documentos")


def test_flota(chat):
    t = chat.dice("estado de mi flota")
    assert "En movimiento: 1" in t and "Detenidos: 1" in t and "Sin señal: 1" in t


def test_no_ve_vehiculos_ajenos(chat):
    ajena, inexistente = chat.dice("ubicación XYZ-999"), chat.dice("ubicación QQQ-111")
    assert ajena.replace("XYZ-999", "") == inexistente.replace("QQQ-111", "")
    # Ids manipulados o viejos: Traccar no los devuelve para este usuario.
    for accion in ("ubicacion|20", "alertas|20", "documentos|20"):
        assert "XYZ" not in chat.dice(accion=accion)
    assert "XYZ-999" in chat.dice("ubicacion XYZ-999", tel="51900000002")
    assert "No encuentro" in chat.dice("ubicacion ABC-123", tel="51900000002")


def test_no_habilitado_y_desconocido_con_tope(chat):
    assert "no están activas" in chat.dice("hola", tel="51900000003")
    for _ in range(3):
        assert "No encuentro este WhatsApp" in chat.dice("hola", tel="51911111111")
    assert chat.manda("hola", tel="51911111111") == []


def test_usuario_deshabilitado_o_vencido(chat):
    chat.m.usuarios[0]["disabled"] = True
    assert "no están activas" in chat.dice("ABC-123")


def test_usuario_vencido(chat):
    chat.m.usuarios[0]["expirationTime"] = "2026-12-01T00:00:00.000+00:00"
    assert "no están activas" in chat.dice("ABC-123")


def test_telefono_repetido_no_adivina(chat):
    chat.m.usuarios[1]["phone"] = "51900000001"
    assert "No encuentro este WhatsApp" in chat.dice("hola")


def test_vinculo_con_codigo_y_sin_telefono(chat):
    h = {"X-Elitetrack": "1"}
    assert chat.http.post("/api/chatbot/codigo", headers={"Cookie": "JSESSIONID=s1"}).status_code == 403
    assert chat.http.post("/api/chatbot/codigo", headers=h).status_code == 401
    assert chat.http.post("/api/chatbot/codigo", headers={**h, "Cookie": "JSESSIONID=s3"}).status_code == 403
    codigo = chat.http.post("/api/chatbot/codigo", headers={**h, "Cookie": "JSESSIONID=s1"}).json()["codigo"]
    quien = {"tel": None, "bsuid": "PE.123"}
    assert "No encuentro" in chat.dice("hola", **quien)
    r = chat.manda(codigo[:4] + " " + codigo[4:], **quien)[0]
    assert "quedó vinculado" in texto(r) and r["recipient"] == "PE.123" and "to" not in r
    assert "ABC-123" in chat.dice("ABC-123", **quien)
    assert "no es válido" in chat.dice(codigo, tel=None, bsuid="PE.999")


def test_codigo_con_intentos_limitados(chat):
    for _ in range(5):
        assert "no es válido" in chat.dice("00000000", tel="51911111111")
    assert chat.manda("00000000", tel="51911111111") == []


def test_bsuid_recordado_deja_de_valer_si_cambia_el_telefono(chat):
    chat.dice("hola", bsuid="PE.1")
    assert "ABC-123" in chat.dice("ABC-123", tel=None, bsuid="PE.1")
    chat.m.usuarios[0]["phone"] = "+51900000777"
    # El caché de usuarios dura 60 s; se simula su vencimiento
    import chat.plataforma as p
    real, p.time = p.time, type("T", (), {"monotonic": staticmethod(lambda: real_mono() + 120)})
    try:
        assert "No encuentro este WhatsApp" in chat.dice("ABC-123", tel=None, bsuid="PE.1")
    finally:
        p.time = real


real_mono = time.monotonic


def test_soporte(chat):
    assert "Escribe tu consulta" in chat.dice(accion="soporte")
    a, b = chat.manda("Mi GPS no\nreporta   desde ayer")
    assert a["to"] == "51900000099" and a["template"]["name"] == "soporte_consulta"
    assert [p["text"] for p in a["template"]["components"][0]["parameters"]] == [
        "Carlos", "+51900000001", "Mi GPS no reporta desde ayer"]
    assert "Enviamos tu consulta" in texto(b)
    chat.m.falla_plantilla = True
    chat.dice("soporte")
    assert "https://wa.me/51900000099" in chat.dice("otra consulta")
    chat.dice("soporte")
    assert "Hola, Carlos" in chat.dice("menú")


def test_repetidos_viejos_y_otros_tipos(chat):
    assert len(chat.manda("hola", mid="igual")) == 1
    assert chat.manda("hola", mid="igual") == []
    assert chat.manda("hola", ts=time.time() - 7200) == []
    assert "solo leo texto" in chat.dice(tipo="audio")


def test_limite_diario(tmp_path):
    c = Chat(tmp_path, limite_diario=2)
    with c.http:
        c.dice("hola"), c.dice("hola")
        assert "límite de consultas" in c.dice("hola")
        assert c.manda("hola") == []


def test_plataforma_caida(chat):
    chat.m.caido = True
    assert "No pudimos completar" in chat.dice("hola")


def test_sesion_caducada_se_reabre(chat):
    chat.dice("ABC-123")
    chat.m.serie = 1
    assert "ABC-123: en movimiento" in chat.dice("ABC-123")


def test_flota_grande_respeta_limites_de_whatsapp(chat):
    chat.m.autos[1] = [auto(100 + i, f"AAA-{i:03d} CAMION DE REPARTO ZONA NORTE") for i in range(120)]
    r = chat.manda(accion="alertas")[0]
    assert len(filas(r)) == 10 and all(len(f["title"]) <= 24 for f in filas(r))
    assert "hasta 50" in chat.dice("alertas de todos")
    assert len(chat.dice("flota")) <= 1024
    assert "AAA-007" in chat.dice("ubicacion aaa 007")


def test_lista_llega_a_todos_los_vehiculos(chat):
    chat.m.autos[1] = [auto(100 + i, f"AAA-{i:03d}", "offline" if i % 2 else "online") for i in reversed(range(31))]
    todos = {f"AAA-{i:03d}" for i in range(31)}
    for inicio in ("ubicacion", "alertas", "alertas||7d", "documentos"):
        r, vistos, paginas = chat.manda(accion=inicio)[0], [], 0
        assert all(t in texto(r) for t in todos) and "más" not in texto(r)
        while True:
            paginas += 1
            assert len(filas(r)) <= 10 and all(len(f["title"]) <= 24 for f in filas(r))
            vistos += [f["title"] for f in filas(r) if f["title"] in todos]
            if not filas(r)[-1]["id"].startswith("mas|"):
                break
            r = chat.manda(accion=filas(r)[-1]["id"])[0]
        assert vistos == sorted(todos) and paginas == 4
    chat.dice(accion="alertas||7d")
    r = chat.manda(accion="mas|8|alertas~7d")[0]
    assert filas(r)[0]["id"] == "alertas|108|7d"
    assert "AAA-030, últimos 7 días" in chat.dice("AAA-030")
    flota = chat.dice("flota")
    assert all(t in flota for t in todos)


def test_entrega_fallida_se_registra(chat):
    chat.crudo({"entry": [{"changes": [{"field": "messages", "value": {"metadata": {"phone_number_id": PID}, "statuses": [
        {"id": "a", "status": "failed", "errors": [{"code": 131049, "title": "x"}]}]}}]}]})
    assert chat.http.get("/salud").json()["entregas_fallidas_mes"] == 1


def test_borra_consultas_de_mas_de_un_anio(chat):
    db = chat.app.state.store.db
    for dias in (366, 364):
        db.execute("INSERT INTO evento (ts, tipo) VALUES (?, 'prueba')", (time.time() - dias * 86400,))
    chat.dice("hola")
    assert chat.app.state.store.contar("prueba", 0) == 1


def test_pagina_de_vinculo(chat):
    assert "Generar código" in chat.http.get("/api/chatbot/vincular").text


def test_utilidades():
    assert digitos("+51 964 392 521") == digitos("964392521") == digitos("0051964392521") == "51964392521"
    v = [auto(1, "ABC-123"), auto(2, "ABC-1234"), auto(3, "Camión 7")]
    assert [x["id"] for x in nombrados("alertas abc 1234", v)] == [2]
    assert [x["id"] for x in nombrados("donde esta camion 7", v)] == [3]
