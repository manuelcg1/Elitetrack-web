import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
  Drawer,
  IconButton,
  Link,
  Stack,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import SimCardIcon from '@mui/icons-material/SimCardOutlined';
import { gestionFetch } from '../inventario/gestionApi';
import { ESTADOS_SIM, MOVIMIENTOS_SIM, SimChip, movimientosSimPara } from './estadosSim';
import SimMovimientoDialog from './SimMovimientoDialog';

const Dato = ({ etiqueta, children }) => (
  <Box sx={{ display: 'flex', gap: 1, py: 0.25 }}>
    <Typography variant="body2" color="text.secondary" sx={{ minWidth: 110 }}>
      {etiqueta}
    </Typography>
    <Typography variant="body2" component="div" sx={{ fontWeight: 500 }}>
      {children || '—'}
    </Typography>
  </Box>
);

/** Panel lateral del SIM: ficha, acciones e historial. */
const SimPanel = ({ simId, yo, onClose, onCambio, avisar }) => {
  const navigate = useNavigate();
  const [sim, setSim] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [error, setError] = useState(null);
  const [movimientoAbierto, setMovimientoAbierto] = useState(false);

  const cargar = useCallback(async () => {
    if (!simId) return;
    setError(null);
    try {
      const [ficha, movs] = await Promise.all([
        gestionFetch(`/sims/${simId}`),
        gestionFetch(`/sims/${simId}/movimientos`),
      ]);
      setSim(ficha);
      setHistorial(movs);
    } catch (e) {
      setError(e.message);
    }
  }, [simId]);

  useEffect(() => {
    setSim(null);
    setHistorial([]);
    cargar();
  }, [cargar]);

  const puedeMover =
    yo?.puede_escribir && sim && movimientosSimPara(sim.estado, yo?.es_admin).length > 0;

  return (
    <Drawer anchor="right" open={Boolean(simId)} onClose={onClose}>
      <Box sx={{ width: { xs: '100vw', sm: 420 }, p: 2.5 }}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between">
          <Box>
            <Typography variant="caption" color="text.secondary">
              Línea SIM
            </Typography>
            <Typography variant="h6" sx={{ lineHeight: 1.3 }}>
              {sim?.numero || '…'}
            </Typography>
          </Box>
          <IconButton onClick={onClose} aria-label="Cerrar">
            <CloseIcon />
          </IconButton>
        </Stack>

        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
        {!sim && !error && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
            <CircularProgress size={28} />
          </Box>
        )}

        {sim && (
          <>
            <Box sx={{ mt: 1, mb: 2 }}>
              <SimChip estado={sim.estado} />
            </Box>
            <Dato etiqueta="ICCID">
              <span style={{ fontFamily: 'monospace' }}>{sim.iccid}</span>
            </Dato>
            <Dato etiqueta="Operador">{sim.operador}</Dato>
            <Dato etiqueta="Plan">{sim.plan}</Dato>
            <Dato etiqueta="Equipo">
              {sim.equipo_id ? (
                <Link
                  component="button"
                  variant="body2"
                  sx={{ fontFamily: 'monospace' }}
                  onClick={() => navigate(`/gestion/inventario?equipo=${sim.equipo_id}`)}
                >
                  {sim.equipo_imei}
                </Link>
              ) : null}
            </Dato>
            <Dato etiqueta="Placa">{sim.placa}</Dato>

            {yo?.puede_escribir && (
              <Button
                variant="contained"
                sx={{ mt: 2 }}
                disabled={!puedeMover}
                onClick={() => setMovimientoAbierto(true)}
              >
                Registrar movimiento
              </Button>
            )}

            <Divider sx={{ my: 2.5 }} />
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Historial
            </Typography>
            <Stack spacing={1.5}>
              {historial.map((m) => (
                <Stack key={m.id} direction="row" spacing={1.25}>
                  <SimCardIcon fontSize="small" color="action" sx={{ mt: 0.25 }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {MOVIMIENTOS_SIM[m.tipo]?.label || m.tipo}
                      {m.equipo_imei ? ` · ${m.equipo_imei}` : ''}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" component="div">
                      {ESTADOS_SIM[m.estado_origen]?.label || 'Nuevo'} →{' '}
                      {ESTADOS_SIM[m.estado_destino]?.label || m.estado_destino}
                    </Typography>
                    {m.motivo && (
                      <Typography variant="body2" color="text.secondary">
                        {m.motivo}
                      </Typography>
                    )}
                    <Typography variant="caption" color="text.secondary">
                      {dayjs(m.ocurrido_at).format('DD/MM/YYYY HH:mm')} · {m.usuario_nombre}
                    </Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>
          </>
        )}
      </Box>

      <SimMovimientoDialog
        open={movimientoAbierto}
        sim={sim}
        esAdmin={yo?.es_admin}
        onClose={() => setMovimientoAbierto(false)}
        onHecho={(_, etiqueta) => {
          setMovimientoAbierto(false);
          avisar(`${etiqueta}: registrado`);
          cargar();
          onCambio();
        }}
      />
    </Drawer>
  );
};

export default SimPanel;
