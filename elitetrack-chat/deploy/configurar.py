"""Crea el archivo .env del bot. Pide las claves sin mostrarlas y las comprueba antes de guardar.

Uso, desde la carpeta del bot:  .venv/bin/python deploy/configurar.py ensayo|produccion
"""
import hashlib
import hmac
import os
import re
import secrets
import sys
from datetime import datetime, timedelta, timezone
from getpass import getpass
from pathlib import Path

import httpx

GRAPH = os.environ.get("GRAPH_BASE", "https://graph.facebook.com")
BASE = Path(__file__).resolve().parent.parent
ENTORNOS = {
    "ensayo": {"TRACCAR_URL": "http://127.0.0.1:8083", "GESTION_URL": "http://127.0.0.1:8090/gestion/api",
               "BASE_DATOS": "/var/lib/elitetrack/chat/chat-ensayo.db"},
    "produccion": {"TRACCAR_URL": "http://127.0.0.1:8082", "GESTION_URL": "http://127.0.0.1:8091/gestion/api",
                   "BASE_DATOS": "/var/lib/elitetrack/chat/chat.db"},
}


def salir(texto):
    raise SystemExit("ERROR: " + texto + "\nNo se guardó nada.")


def clave(texto):
    v = getpass(texto + " (no se verá al pegar): ").strip()
    if not v or re.search(r"\s", v):
        salir("valor vacío o con espacios")
    return v


def token_traccar(url, gestion):
    correo = input("Correo del usuario de servicio [chat@elitetrack.local]: ").strip() or "chat@elitetrack.local"
    with httpx.Client(timeout=20, trust_env=False) as c:
        r = c.post(url + "/api/session", data={"email": correo, "password": getpass("Contraseña: ")})
        if r.status_code != 200:
            salir(f"Traccar no aceptó el usuario o la contraseña (HTTP {r.status_code})")
        u = r.json()
        if not u.get("administrator") or u.get("roleId"):
            salir("el usuario debe ser administrador y no tener rol")
        galleta = "; ".join(f"{k.name}={k.value}" for k in c.cookies.jar)
        vence = datetime.now(timezone.utc) + timedelta(days=365)
        r = httpx.post(url + "/api/session/token", data={"expiration": vence.strftime("%Y-%m-%dT%H:%M:%SZ")},
                       headers={"Cookie": galleta}, trust_env=False, timeout=20)
        if r.status_code != 200:
            salir(f"no se pudo generar el token de Traccar (HTTP {r.status_code})")
        token = r.text.strip().strip('"')
        r = httpx.get(url + "/api/users", headers={"Authorization": "Bearer " + token}, trust_env=False, timeout=20)
        if r.status_code != 200:
            salir(f"el token de Traccar no funciona (HTTP {r.status_code})")
        print(f"Traccar: correcto, {len(r.json())} usuarios. El token vence el {vence:%d/%m/%Y}")
        r = httpx.get(gestion + "/yo", headers={"Cookie": galleta}, trust_env=False, timeout=20)
        if r.status_code != 200:
            salir(f"Gestión no respondió bien (HTTP {r.status_code})")
        print("Gestión: correcto")
    return token


def claves_meta(phone_id, version):
    token = clave("Token de WhatsApp del usuario del sistema")
    secreto = clave("Clave secreta de la app")
    # La firma demuestra que la clave secreta pertenece a la misma app que el token. Solo lee datos del número.
    prueba = hmac.new(secreto.encode(), token.encode(), hashlib.sha256).hexdigest()
    r = httpx.get(f"{GRAPH}/{version}/{phone_id}", timeout=20, headers={"Authorization": "Bearer " + token},
                  params={"fields": "display_phone_number,verified_name", "appsecret_proof": prueba})
    d = r.json()
    if r.status_code != 200:
        salir("Meta respondió: " + str(d.get("error", {}).get("message", r.status_code)))
    print("Meta: correcto,", d.get("verified_name"), d.get("display_phone_number"))
    return token, secreto


def principal():
    if len(sys.argv) != 2 or sys.argv[1] not in ENTORNOS:
        salir("indica el entorno: ensayo o produccion")
    destino = BASE / ".env"
    if destino.exists():
        salir("ya existe .env; muévelo antes si quieres crearlo de nuevo")
    texto = (BASE / ".env.example").read_text(encoding="utf-8")
    fijo = {k: re.search(rf"^{k}=(.*)$", texto, re.M).group(1) for k in ("WHATSAPP_PHONE_NUMBER_ID", "GRAPH_VERSION")}
    valores = {**ENTORNOS[sys.argv[1]], "WHATSAPP_VERIFY_TOKEN": secrets.token_hex(24)}
    valores.update({k: os.environ[k] for k in ("TRACCAR_URL", "GESTION_URL") if os.environ.get(k)})
    valores["TRACCAR_TOKEN"] = token_traccar(valores["TRACCAR_URL"], valores["GESTION_URL"])
    valores["WHATSAPP_TOKEN"], valores["WHATSAPP_APP_SECRET"] = claves_meta(
        fijo["WHATSAPP_PHONE_NUMBER_ID"], fijo["GRAPH_VERSION"])
    for k, v in valores.items():
        texto, n = re.subn(rf"^{k}=.*$", lambda _: f"{k}={v}", texto, flags=re.M)
        assert n == 1, k
    with os.fdopen(os.open(destino, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as f:
        f.write(texto)
    print("Listo: .env guardado, solo lo puede leer tu usuario")


if __name__ == "__main__":
    principal()
