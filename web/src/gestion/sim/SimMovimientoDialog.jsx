import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from '@mui/material';
import { gestionFetch, query } from '../inventario/gestionApi';
import { movimientosSimPara } from './estadosSim';

/** Registrar un movimiento de SIM: activar, cambiar de equipo, suspender, reactivar, retirar o dar de baja. */
const SimMovimientoDialog = ({ open, sim, esAdmin, onClose, onHecho }) => {
  const opciones = useMemo(
    () => (sim ? movimientosSimPara(sim.estado, esAdmin) : []),
    [sim, esAdmin],
  );
  const [tipo, setTipo] = useState('');
  const [equipo, setEquipo] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [equipos, setEquipos] = useState([]);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const opcion = opciones.find((o) => o.tipo === tipo);

  useEffect(() => {
    if (!open) return;
    setTipo(opciones[0]?.tipo || '');
    setEquipo(null);
    setBusqueda('');
    setMotivo('');
    setError(null);
  }, [open, opciones]);

  // Equipos que pueden recibir el SIM: sin SIM y no dados de baja
  useEffect(() => {
    if (!open || !opcion?.equipo) return undefined;
    const t = setTimeout(() => {
      gestionFetch(
        `/equipos${query({
          q: busqueda.trim(),
          estado: 'ALMACEN,CUSTODIA,INSTALADO,EN_REVISION',
          limite: 30,
        })}`,
      )
        .then((r) => setEquipos(r.items.filter((e) => !e.sim_iccid)))
        .catch(() => setEquipos([]));
    }, 250);
    return () => clearTimeout(t);
  }, [open, opcion, busqueda]);

  const listo = opcion && (!opcion.equipo || equipo) && (!opcion.motivo || motivo.trim());

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      const r = await gestionFetch(`/sims/${sim.id}/movimientos`, {
        method: 'POST',
        body: {
          tipo,
          equipo_id: opcion.equipo ? equipo.id : null,
          motivo: motivo.trim() || null,
        },
      });
      onHecho(r, opcion.label);
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open={open} onClose={guardando ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>Movimiento del SIM {sim?.numero}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {opciones.length === 0 ? (
            <Alert severity="info">Este SIM no admite más movimientos.</Alert>
          ) : (
            <TextField
              select
              label="Movimiento"
              value={tipo}
              onChange={(e) => {
                setTipo(e.target.value);
                setEquipo(null);
              }}
            >
              {opciones.map((o) => (
                <MenuItem key={o.tipo} value={o.tipo}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
          )}

          {opcion?.equipo && (
            <Autocomplete
              options={equipos}
              value={equipo}
              onChange={(_, v) => setEquipo(v)}
              inputValue={busqueda}
              onInputChange={(_, v) => setBusqueda(v)}
              filterOptions={(x) => x}
              getOptionLabel={(e) => [e.imei, e.placa, e.cliente].filter(Boolean).join(' · ')}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              noOptionsText="No hay equipos sin SIM con ese dato"
              renderInput={(p) => <TextField {...p} label="Equipo (IMEI o placa)" required />}
            />
          )}

          {opcion?.motivo && (
            <TextField
              label="Motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              required
              multiline
              minRows={2}
            />
          )}

          {tipo === 'BAJA' && (
            <Alert severity="warning">
              La baja es definitiva: el SIM no podrá volver a usarse.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={guardando}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          color={tipo === 'BAJA' ? 'error' : 'primary'}
          onClick={guardar}
          disabled={!listo || guardando}
        >
          Registrar
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SimMovimientoDialog;
