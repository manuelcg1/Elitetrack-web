import { Chip } from '@mui/material';

/** Estados de una línea SIM. */
export const ESTADOS_SIM = {
  ALMACEN: { label: 'En almacén', color: '#4A5056', bg: 'rgba(74,80,86,0.10)' },
  ACTIVO: { label: 'Activo', color: '#00B848', bg: 'rgba(0,230,91,0.12)' },
  SUSPENDIDO: { label: 'Suspendido', color: '#CC9200', bg: 'rgba(255,184,0,0.12)' },
  BAJA: { label: 'Baja', color: '#CC2640', bg: 'rgba(255,61,87,0.12)' },
};

/** Operadores frecuentes; se suman los que ya existan en la base. */
export const OPERADORES_BASE = ['Bitel', 'Claro', 'Entel', 'Movistar'];

/**
 * Movimientos de SIM (mismo ciclo que gestion.sim_transicion en la base).
 * La base valida todo; esto solo decide qué se ofrece en pantalla.
 */
export const MOVIMIENTOS_SIM = {
  INGRESO: { label: 'Ingreso al almacén' },
  ACTIVAR: { label: 'Activar en un equipo', desde: ['ALMACEN'], equipo: true },
  CAMBIO_EQUIPO: {
    label: 'Cambiar a otro equipo',
    desde: ['ACTIVO'],
    equipo: true,
    motivo: true,
  },
  SUSPENDER: { label: 'Suspender', desde: ['ACTIVO'], motivo: true },
  REACTIVAR: { label: 'Reactivar', desde: ['SUSPENDIDO'] },
  RETIRAR: { label: 'Retirar (vuelve al almacén)', desde: ['ACTIVO', 'SUSPENDIDO'], motivo: true },
  BAJA: {
    label: 'Dar de baja',
    desde: ['ALMACEN', 'ACTIVO', 'SUSPENDIDO'],
    motivo: true,
    admin: true,
  },
};

export const movimientosSimPara = (estado, esAdmin) =>
  Object.entries(MOVIMIENTOS_SIM)
    .filter(([, m]) => m.desde?.includes(estado) && (!m.admin || esAdmin))
    .map(([tipo, m]) => ({ tipo, ...m }));

export const SimChip = ({ estado, size = 'small' }) => {
  const meta = ESTADOS_SIM[estado];
  if (!meta) return <Chip size={size} label={estado || '—'} />;
  return (
    <Chip
      size={size}
      label={meta.label}
      sx={{ color: meta.color, backgroundColor: meta.bg, fontWeight: 600, borderRadius: 1 }}
    />
  );
};

/** Solo dígitos, con largo máximo (para ICCID y número). */
export const soloDigitos = (texto, max) => texto.replace(/\D/g, '').slice(0, max);
