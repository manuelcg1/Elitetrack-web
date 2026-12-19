import { Chip } from '@mui/material';

/** Colores de la situación de un documento (mismos del prototipo). */
export const SITUACIONES = {
  VENCIDO: { label: 'Vencido', color: '#991B1B', bg: '#FEE2E2' },
  FALTA: { label: 'Falta cargar', color: '#334155', bg: '#F1F5F9' },
  POR_VENCER: { label: 'Por vencer', color: '#9A3412', bg: '#FFEDD5' },
  VIGENTE: { label: 'Vigente', color: '#166534', bg: '#DCFCE7' },
  REEMPLAZADO: { label: 'Reemplazado', color: '#475569', bg: '#F1F5F9' },
  ANULADO: { label: 'Anulado', color: '#8A9099', bg: '#F1F5F9' },
};

const texto = (situacion, dias) => {
  if (situacion === 'VENCIDO') {
    if (dias === 0) return 'Vence hoy';
    return dias === -1 ? 'Vencido hace 1 día' : `Vencido hace ${-dias} días`;
  }
  if (situacion === 'POR_VENCER') {
    if (dias === 0) return 'Vence hoy';
    return dias === 1 ? 'Vence mañana' : `Vence en ${dias} días`;
  }
  return SITUACIONES[situacion]?.label || situacion;
};

export const SituacionChip = ({ situacion, dias, size = 'small' }) => {
  const meta = SITUACIONES[situacion] || SITUACIONES.FALTA;
  return (
    <Chip
      size={size}
      label={texto(situacion, dias)}
      sx={{ color: meta.color, backgroundColor: meta.bg, fontWeight: 600, borderRadius: 99 }}
    />
  );
};

/** Enlace del archivo: la API lo sirve con la misma sesión de Traccar. */
export const urlArchivo = (documentoId) => `/gestion/api/documentos/${documentoId}/archivo`;

export const etiquetaArchivo = (mime) => {
  if (mime === 'application/pdf') return 'PDF';
  if (mime === 'image/png') return 'PNG';
  if (mime === 'image/webp') return 'WEBP';
  return 'JPG';
};
