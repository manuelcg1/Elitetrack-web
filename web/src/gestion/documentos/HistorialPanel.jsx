import { useCallback, useEffect, useState } from 'react';
import dayjs from 'dayjs';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  IconButton,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { gestionFetch, query } from '../inventario/gestionApi';
import { SituacionChip, etiquetaArchivo, urlArchivo } from './situacion';

const fecha = (f) => (f ? dayjs(f).format('DD/MM/YYYY') : '—');

/** Historial de documentos de una placa, agrupado por tipo; permite anular el vigente. */
const HistorialPanel = ({ vehiculo, yo, onClose, onCambio, onRenovar, avisar }) => {
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState(null);
  const [anulando, setAnulando] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    if (!vehiculo) return;
    setError(null);
    try {
      setDocs(await gestionFetch(`/documentos/historial${query({ vehiculo_id: vehiculo.id })}`));
    } catch (e) {
      setError(e.message);
    }
  }, [vehiculo]);

  useEffect(() => {
    setDocs(null);
    cargar();
  }, [cargar]);

  const anular = async () => {
    setGuardando(true);
    try {
      await gestionFetch(`/documentos/${anulando.id}/anular`, {
        method: 'POST',
        body: { motivo: motivo.trim() },
      });
      setAnulando(null);
      avisar('Documento anulado');
      cargar();
      onCambio();
    } catch (e) {
      avisar(e.message, 'error');
    } finally {
      setGuardando(false);
    }
  };

  // Agrupar por tipo, en el orden en que llegan (más reciente primero)
  const grupos = [];
  (docs || []).forEach((d) => {
    let g = grupos.find((x) => x.tipo === d.tipo);
    if (!g) {
      g = { tipo: d.tipo, nombre: d.tipo_nombre, items: [] };
      grupos.push(g);
    }
    g.items.push(d);
  });

  return (
    <Drawer anchor="right" open={Boolean(vehiculo)} onClose={onClose}>
      <Box sx={{ width: { xs: '100vw', sm: 440 }, p: 2.5 }}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between">
          <Box>
            <Typography variant="caption" color="text.secondary">
              Documentos del vehículo
            </Typography>
            <Typography variant="h6" sx={{ lineHeight: 1.3 }}>
              {vehiculo?.placa}
            </Typography>
            {vehiculo?.cliente && !yo?.es_cliente && (
              <Typography variant="body2" color="text.secondary">
                {vehiculo.cliente}
              </Typography>
            )}
          </Box>
          <IconButton onClick={onClose} aria-label="Cerrar">
            <CloseIcon />
          </IconButton>
        </Stack>

        {yo?.puede_subir_documentos && (
          <Button variant="contained" sx={{ mt: 2 }} onClick={() => onRenovar({ vehiculo })}>
            Subir documento
          </Button>
        )}

        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
        {!docs && !error && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
            <CircularProgress size={28} />
          </Box>
        )}
        {docs && docs.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
            Esta placa todavía no tiene documentos cargados.
          </Typography>
        )}

        {grupos.map((g) => (
          <Box key={g.tipo} sx={{ mt: 2.5 }}>
            <Divider sx={{ mb: 1.5 }} />
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              <Typography variant="subtitle2">{g.nombre}</Typography>
              {yo?.puede_subir_documentos && g.items[0].estado === 'VIGENTE' && (
                <Button
                  size="small"
                  onClick={() => onRenovar({ vehiculo, tipo: g.tipo, renovar: true })}
                >
                  Renovar
                </Button>
              )}
            </Stack>
            <Stack spacing={1.25} sx={{ mt: 1 }}>
              {g.items.map((d) => (
                <Box
                  key={d.id}
                  sx={{
                    opacity: d.estado === 'VIGENTE' ? 1 : 0.65,
                    pl: 1,
                    borderLeft: '3px solid',
                    borderColor: d.estado === 'VIGENTE' ? 'primary.main' : 'divider',
                  }}
                >
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                    <SituacionChip situacion={d.situacion} dias={d.dias_restantes} />
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {d.numero || 'Sin número'}
                    </Typography>
                    <Link href={urlArchivo(d.id)} target="_blank" rel="noopener" variant="body2">
                      {etiquetaArchivo(d.mime)}
                    </Link>
                  </Stack>
                  <Typography variant="caption" color="text.secondary" component="div">
                    Emisión {fecha(d.emision)} · Vence {d.vence ? fecha(d.vencimiento) : 'no vence'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" component="div">
                    Subido {dayjs(d.subido_at).format('DD/MM/YYYY HH:mm')} · {d.subido_por}
                  </Typography>
                  {d.estado === 'ANULADO' && (
                    <Typography variant="caption" color="error" component="div">
                      Anulado por {d.anulado_por}: {d.motivo_anulacion}
                    </Typography>
                  )}
                  {d.estado === 'VIGENTE' && yo?.puede_escribir && (
                    <Link
                      component="button"
                      variant="caption"
                      color="error"
                      onClick={() => {
                        setMotivo('');
                        setAnulando(d);
                      }}
                    >
                      Anular (carga errónea)
                    </Link>
                  )}
                </Box>
              ))}
            </Stack>
          </Box>
        ))}
      </Box>

      <Dialog open={Boolean(anulando)} onClose={() => setAnulando(null)} fullWidth maxWidth="xs">
        <DialogTitle>Anular documento</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Use esto solo si el documento se cargó por error. Si reemplazó a otro, el anterior
            vuelve a quedar vigente.
          </Typography>
          <TextField
            label="Motivo"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            fullWidth
            multiline
            minRows={2}
            autoFocus
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAnulando(null)} disabled={guardando}>
            Cancelar
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={anular}
            disabled={motivo.trim().length < 3 || guardando}
          >
            Anular
          </Button>
        </DialogActions>
      </Dialog>
    </Drawer>
  );
};

export default HistorialPanel;
