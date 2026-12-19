/**
 * Cliente de la API del módulo de gestión (/gestion/api).
 *
 * La API vive en el mismo dominio que Traccar, así que el navegador envía la
 * cookie de sesión de Traccar y no hace falta otro login. Los errores de la API
 * ya vienen en español y listos para mostrar (campo "detail").
 */
const BASE = '/gestion/api';

export class GestionError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

const leer = (texto) => {
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return texto;
  }
};

export const gestionFetch = async (ruta, { method = 'GET', body, form } = {}) => {
  const init = { method, credentials: 'same-origin', headers: {} };
  if (form) {
    init.body = form;
  } else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const respuesta = await fetch(`${BASE}${ruta}`, init);
  const datos = leer(await respuesta.text());
  if (!respuesta.ok) {
    let mensaje = datos?.detail ?? (typeof datos === 'string' ? datos : null);
    if (Array.isArray(mensaje)) {
      // Errores de validación de la API: lista de {loc, msg}
      mensaje = mensaje.map((d) => `${d.loc?.slice(-1)[0] ?? ''}: ${d.msg}`).join(' · ');
    }
    throw new GestionError(mensaje || `Error ${respuesta.status}`, respuesta.status);
  }
  return datos;
};

/**
 * Usuario y permisos en el módulo (/yo), compartido por el menú y las páginas.
 * Se guarda un minuto para no repetir la consulta en cada pantalla.
 */
let yoGuardado = null;
export const obtenerYo = () => {
  if (!yoGuardado || yoGuardado.hasta < Date.now()) {
    const promesa = gestionFetch('/yo').catch((e) => {
      yoGuardado = null;
      throw e;
    });
    yoGuardado = { promesa, hasta: Date.now() + 60000 };
  }
  return yoGuardado.promesa;
};

/** Arma ?a=1&b=2 omitiendo valores vacíos. */
export const query = (params) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') p.append(k, v);
  });
  const texto = p.toString();
  return texto ? `?${texto}` : '';
};
