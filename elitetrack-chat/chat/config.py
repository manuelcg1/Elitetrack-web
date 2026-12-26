"""Configuración por variables de entorno. Si falta un dato obligatorio, el servicio no arranca."""
import os
from dataclasses import dataclass

OBLIGATORIAS = (
    "TRACCAR_URL", "TRACCAR_TOKEN", "GESTION_URL", "WHATSAPP_TOKEN",
    "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN",
)


@dataclass(frozen=True)
class Config:
    traccar_url: str
    traccar_token: str
    gestion_url: str
    wa_token: str
    wa_phone_id: str
    wa_secret: str
    wa_verify: str
    graph_version: str = "v22.0"
    soporte_telefono: str = ""
    soporte_plantilla: str = "soporte_consulta"
    soporte_idioma: str = "es_PE"
    limite_diario: int = 60
    max_resumen: int = 50
    plataforma_url: str = "https://app.elitetrack.site"
    zona: str = "America/Lima"
    base_datos: str = "chat.db"


def cargar(env=os.environ) -> Config:
    faltan = [k for k in OBLIGATORIAS if not env.get(k)]
    if faltan:
        raise RuntimeError("Faltan variables: " + ", ".join(faltan))
    return Config(
        traccar_url=env["TRACCAR_URL"].rstrip("/"),
        traccar_token=env["TRACCAR_TOKEN"],
        gestion_url=env["GESTION_URL"].rstrip("/"),
        wa_token=env["WHATSAPP_TOKEN"],
        wa_phone_id=env["WHATSAPP_PHONE_NUMBER_ID"],
        wa_secret=env["WHATSAPP_APP_SECRET"],
        wa_verify=env["WHATSAPP_VERIFY_TOKEN"],
        graph_version=env.get("GRAPH_VERSION") or "v22.0",
        soporte_telefono="".join(c for c in env.get("SOPORTE_TELEFONO", "") if c.isdigit()),
        soporte_plantilla=env.get("SOPORTE_PLANTILLA") or "soporte_consulta",
        soporte_idioma=env.get("SOPORTE_IDIOMA") or "es_PE",
        limite_diario=int(env.get("LIMITE_DIARIO_USUARIO") or 60),
        max_resumen=int(env.get("MAX_VEHICULOS_RESUMEN") or 50),
        plataforma_url=(env.get("PLATAFORMA_URL") or "https://app.elitetrack.site").rstrip("/"),
        zona=env.get("ZONA_HORARIA") or "America/Lima",
        base_datos=env.get("BASE_DATOS") or "chat.db",
    )
