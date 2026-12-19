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
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import BuildIcon from '@mui/icons-material/BuildOutlined';
import SimCardIcon from '@mui/icons-material/SimCardOutlined';
import { gestionFetch } from './gestionApi';
import { ESTADOS_ATENCION, EstadoChip, MOVIMIENTOS } from './estados';
import MovimientoDialog from './MovimientoDialog';
import AtencionDialog from './AtencionDialog';
import SimFormDialog from '../sim/SimFormDialog';

const Dato = ({ etiqueta, children }) => (
  <Box sx={{ display: 'flex', gap: 1, py: 0.25 }}>
    <Typography variant="body2" color="text.secondary" sx={{ minWidth: 120 }}>
      {etiqueta}
    </Typography>
    <Typography variant="body2" sx={{ fontWeight: 500 }}>
      {children || '—'}
    </Typography>
  </Box>
);

const Check = ({ ok, children }) => (
  <Stack direction="row" spacing={1} alignItems="center">
    {ok ? (
      <CheckCircleIcon fontSize="small" sx={{ color: '#00B848' }} />
    ) : (
      <RadioButtonUncheckedIcon fontSize="small" color="disabled" />
    )}
    <Typography variant="body2" color={ok ? 'text.primary' : 'text.secondary'}>
      {children}
    </Typography>
  </Stack>
);

const ICONOS = { MOVIMIENTO: SwapHorizIcon, ATENCION: BuildIcon, SIM: SimCardIcon };

const etiquetaEvento = (item) => {
  if (item.fuente === 'MOVIMIENTO') return MOVIMIENTOS[item.evento] || item.evento;
  if (item.fuente === 'ATENCION') {
    const destino = item.detalle?.split(' → ').pop();
    return `Atención ${item.evento.toLowerCase().replaceAll('_', ' ')} · ${ESTADOS_ATENCION[destino] || destino}`;
  }
  return `SIM · ${item.evento.toLowerCase()}`;
};

/** Panel lateral con la ficha, la verificación, las acciones y la línea de tiempo del equipo. */
const EquipoPanel = ({ equipoId, yo, onClose, onCambio, avisar }) => {
  const [equipo, setEquipo] = useState(null);
  const [linea, setLinea] = useState([]);
  const [permitidos, setPermitidos] = useState({ opciones: [] });
  const [error, setError] = useState(null);
  const [movimientoAbierto, setMovimientoAbierto] = useState(false);
  const [atencionAbierta, setAtencionAbierta] = useState(false);
  const [simAbierto, setSimAbierto] = useState(false);
  const navigate = useNavigate();

  const cargar = useCallback(async () => {
    if (!equipoId) return;
    setError(null);
    try {
      const [ficha, tiempo, perm] = await Promise.all([
        gestionFetch(`/equipos/${equipoId}`),
        gestionFetch(`/equipos/${equipoId}/linea-tiempo`),
        gestionFetch(`/equipos/${equipoId}/movimientos-permitidos`),
      ]);
      setEquipo(ficha);
      setLinea(tiempo);
      setPermitidos(perm);
    } catch (e) {
      setError(e.message);
    }
  }, [equipoId]);

  useEffect(() => {
    setEquipo(null);
    setLinea([]);
    cargar();
  }, [cargar]);

  const verificacion = equipo?.ultima_verificacion;
  const puedeMover = yo?.puede_escribir && permitidos.opciones.some((o) => o.permitido);
  const puedeAsignarSim =
    yo?.puede_escribir && equipo && !['BAJA', 'DESVINCULADO'].includes(equipo.estado);

  return (
    <Drawer anchor="right" open={Boolean(equipoId)} onClose={onClose}>
      <Box sx={{ width: { xs: '100vw', sm: 460 }, p: 2.5 }}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between">
          <Box>
            <Typography variant="caption" color="text.secondary">
              Equipo GPS
            </Typography>
            <Typography variant="h6" sx={{ fontFamily: 'monospace', lineHeight: 1.3 }}>
              {equipo?.imei || '…'}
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
        {!equipo && !error && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
            <CircularProgress size={28} />
          </Box>
        )}

        {equipo && (
          <>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1, mb: 2 }}>
              <EstadoChip estado={equipo.estado} />
              {equipo.propietario === 'CLIENTE' && (
                <Typography variant="caption" color="text.secondary">
                  GPS del cliente
                </Typography>
              )}
            </Stack>

            {equipo.por_regularizar && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                Dado de alta desde Traccar. Complete el modelo y regularícelo con su placa.
              </Alert>
            )}

            <Dato etiqueta="Modelo">{[equipo.marca, equipo.modelo].filter(Boolean).join(' ')}</Dato>
            <Dato etiqueta="N.º de serie">{equipo.serie}</Dato>
            <Dato etiqueta="Placa">{equipo.placa}</Dato>
            <Dato etiqueta="Cliente">{equipo.cliente}</Dato>
            {equipo.estado === 'CUSTODIA' && (
              <Dato etiqueta="Técnico">{equipo.tecnico_custodia}</Dato>
            )}
            <Dato etiqueta="SIM">
              {equipo.sim_iccid ? (
                <Link
                  component="button"
                  variant="body2"
                  onClick={async () => {
                    // Abre la ficha del SIM en Líneas SIM
                    const r = await gestionFetch(`/sims?q=${equipo.sim_iccid}&limite=1`);
                    if (r.items[0]) navigate(`/gestion/sim?sim=${r.items[0].id}`);
                  }}
                >
                  {equipo.sim_numero || equipo.sim_iccid} · {equipo.sim_estado?.toLowerCase()}
                </Link>
              ) : (
                puedeAsignarSim && (
                  <Link component="button" variant="body2" onClick={() => setSimAbierto(true)}>
                    Asignar SIM
                  </Link>
                )
              )}
            </Dato>
            <Dato etiqueta="Atenciones abiertas">{String(equipo.atenciones_abiertas)}</Dato>

            {equipo.estado === 'INSTALADO' && verificacion && (
              <Box sx={{ mt: 2, p: 1.5, borderRadius: 1, bgcolor: 'action.hover' }}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  Verificación de la instalación ·{' '}
                  {equipo.verificacion === 'VERIFICADA' ? 'verificada' : 'pendiente'}
                </Typography>
                <Check ok={verificacion.gps_fix}>Fix GPS válido</Check>
                <Check ok={verificacion.alimentacion_externa}>Alimentación externa</Check>
                <Check ok={verificacion.ignicion}>Ignición detectada</Check>
                <Check ok={verificacion.power_cut}>Prueba de corte de energía (opcional)</Check>
                {verificacion.verificado_at && (
                  <Typography variant="caption" color="text.secondary">
                    Verificada {dayjs(verificacion.verificado_at).format('DD/MM/YYYY HH:mm')} ·{' '}
                    {verificacion.verificado_por}
                  </Typography>
                )}
              </Box>
            )}

            {yo?.puede_escribir && (
              <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
                <Button
                  variant="contained"
                  disabled={!puedeMover}
                  onClick={() => setMovimientoAbierto(true)}
                >
                  Registrar movimiento
                </Button>
                <Button variant="outlined" onClick={() => setAtencionAbierta(true)}>
                  Abrir atención
                </Button>
              </Stack>
            )}

            <Divider sx={{ my: 2.5 }} />
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Historial
            </Typography>
            <Stack spacing={1.5}>
              {linea.map((item) => {
                const Icono = ICONOS[item.fuente] || SwapHorizIcon;
                return (
                  <Stack
                    key={`${item.fuente}-${item.referencia_id}-${item.fecha}`}
                    direction="row"
                    spacing={1.25}
                  >
                    <Icono fontSize="small" color="action" sx={{ mt: 0.25 }} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {etiquetaEvento(item)}
                        {item.placa ? ` · ${item.placa}` : ''}
                      </Typography>
                      {item.fuente === 'MOVIMIENTO' && (
                        <Typography variant="caption" color="text.secondary" component="div">
                          {item.detalle}
                        </Typography>
                      )}
                      {item.comentario && (
                        <Typography variant="body2" color="text.secondary">
                          {item.comentario}
                        </Typography>
                      )}
                      <Typography variant="caption" color="text.secondary">
                        {dayjs(item.fecha).format('DD/MM/YYYY HH:mm')} · {item.usuario}
                      </Typography>
                    </Box>
                  </Stack>
                );
              })}
            </Stack>
          </>
        )}
      </Box>

      <MovimientoDialog
        open={movimientoAbierto}
        equipo={equipo}
        opciones={permitidos.opciones}
        onClose={() => setMovimientoAbierto(false)}
        onHecho={(resultado, aviso) => {
          setMovimientoAbierto(false);
          avisar(
            aviso || `${MOVIMIENTOS[resultado.movimiento.tipo]} registrado`,
            aviso ? 'warning' : 'success',
          );
          cargar();
          onCambio();
        }}
      />
      <SimFormDialog
        open={simAbierto}
        equipo={equipo}
        onClose={() => setSimAbierto(false)}
        onHecho={(sim) => {
          setSimAbierto(false);
          avisar(`SIM ${sim.numero} activo en el equipo`);
          cargar();
          onCambio();
        }}
      />
      <AtencionDialog
        open={atencionAbierta}
        equipo={equipo}
        onClose={() => setAtencionAbierta(false)}
        onHecho={() => {
          setAtencionAbierta(false);
          avisar('Atención abierta', 'success');
          cargar();
          onCambio();
        }}
      />
    </Drawer>
  );
};

export default EquipoPanel;
