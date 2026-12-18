import { Chip } from '@mui/material';

/** Estados del equipo (mismos colores de marca que el inventario anterior). */
export const ESTADOS = {
  ALMACEN: { label: 'Almacén', color: '#4A5056', bg: 'rgba(74,80,86,0.10)' },
  CUSTODIA: { label: 'Custodia', color: '#CC9200', bg: 'rgba(255,184,0,0.12)' },
  INSTALADO: { label: 'Instalado', color: '#00B848', bg: 'rgba(0,230,91,0.12)' },
  EN_REVISION: { label: 'En revisión', color: '#1565C0', bg: 'rgba(33,150,243,0.12)' },
  BAJA: { label: 'Baja', color: '#CC2640', bg: 'rgba(255,61,87,0.12)' },
  DESVINCULADO: { label: 'Desvinculado', color: '#8A9099', bg: 'rgba(138,144,153,0.10)' },
};

export const MOVIMIENTOS = {
  INGRESO: 'Ingreso al inventario',
  ASIGNAR_TECNICO: 'Asignar a técnico',
  REINGRESO: 'Reingreso a almacén',
  INSTALAR: 'Instalar',
  TRASLADO: 'Traslado a otra placa',
  DESINSTALAR: 'Desinstalar',
  ENVIAR_REVISION: 'Enviar a revisión',
  REPARADO: 'Reparado (vuelve a almacén)',
  BAJA: 'Dar de baja',
  ALTA_TRACCAR: 'Alta desde Traccar',
  REGULARIZAR: 'Regularizar',
  DESVINCULAR: 'Desvincular GPS del cliente',
  ANULACION: 'Anular último movimiento',
};

export const ESTADOS_ATENCION = {
  SUGERIDA: 'Sugerida',
  ABIERTA: 'Abierta',
  PROGRAMADA: 'Programada',
  EN_CURSO: 'En curso',
  CERRADA: 'Cerrada',
  CANCELADA: 'Cancelada',
};

export const EstadoChip = ({ estado, size = 'small' }) => {
  const meta = ESTADOS[estado];
  if (!meta) return <Chip size={size} label={estado || '—'} />;
  return (
    <Chip
      size={size}
      label={meta.label}
      sx={{ color: meta.color, backgroundColor: meta.bg, fontWeight: 600, borderRadius: 1 }}
    />
  );
};
