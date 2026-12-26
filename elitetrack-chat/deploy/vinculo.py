"""Consulta o crea el vínculo entre la cuenta de WhatsApp y la app. Sin él, Meta no envía los mensajes al webhook.

Uso, desde la carpeta del bot:  .venv/bin/python deploy/vinculo.py [vincular]
"""
import sys
from pathlib import Path

import httpx

CUENTA = "2535147580343356"
env = dict(l.split("=", 1) for l in (Path(__file__).parent.parent / ".env").read_text().splitlines()
           if "=" in l and not l.startswith("#"))


def pedir(metodo, ruta):
    d = httpx.request(metodo, f"https://graph.facebook.com/{env['GRAPH_VERSION']}/{CUENTA}/{ruta}", timeout=20,
                      headers={"Authorization": "Bearer " + env["WHATSAPP_TOKEN"]}).json()
    if "error" in d:
        raise SystemExit("Meta respondió: " + d["error"].get("message", "error"))
    return d


if sys.argv[1:] == ["vincular"]:
    print("Vincular:", pedir("POST", "subscribed_apps"))
apps = [a.get("whatsapp_business_api_data", {}).get("name") for a in pedir("GET", "subscribed_apps")["data"]]
print("Apps vinculadas:", apps or "ninguna")
ids = [n["id"] for n in pedir("GET", "phone_numbers")["data"]]
print("El número del bot está en esta cuenta:", env["WHATSAPP_PHONE_NUMBER_ID"] in ids)
