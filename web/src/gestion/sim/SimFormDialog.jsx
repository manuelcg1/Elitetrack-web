import { useEffect, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { gestionFetch, query } from '../inventario/gestionApi';
import { OPERADORES_BASE, soloDigitos } from './estadosSim';

const VACIO = { iccid: '', numero: '', operador: '', plan: '' };

/**
 * Registrar un SIM. Sin equipo: entra al almacén.
 * Con equipo: se puede registrar uno nuevo o tomar uno del almacén, y queda activo en ese equipo.
 */
const SimFormDialog = ({ open, equipo, onClose, onHecho }) => {
  const [modo, setModo] = useState('nuevo');
  const [form, setForm] = useState(VACIO);
  const [operadores, setOperadores] = useState(OPERADORES_BASE);
  const [busqueda, setBusqueda] = useState('');
  const [disponibles, setDisponibles] = useState([]);
  const [elegido, setElegido] = useState(null);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setModo('nuevo');
    setForm(VACIO);
    setBusqueda('');
    setElegido(null);
    setError(null);
    gestionFetch('/sims/resumen')
      .then((r) =>
        setOperadores([...new Set([...OPERADORES_BASE, ...(r.operadores || [])])].sort()),
      )
      .catch(() => {});
  }, [open]);

  // SIM disponibles en almacén (solo al asignar a un equipo)
  useEffect(() => {
    if (!open || !equipo || modo !== 'almacen') return undefined;
    const t = setTimeout(() => {
      gestionFetch(`/sims${query({ estado: 'ALMACEN', q: busqueda.trim(), limite: 20 })}`)
        .then((r) => setDisponibles(r.items))
        .catch(() => setDisponibles([]));
    }, 250);
    return () => clearTimeout(t);
  }, [open, equipo, modo, busqueda]);

  const cambiar = (campo, max) => (e) =>
    setForm((f) => ({ ...f, [campo]: max ? soloDigitos(e.target.value, max) : e.target.value }));

  const iccidOk = /^[0-9]{18,22}$/.test(form.iccid);
  const numeroOk = /^[0-9]{9,15}$/.test(form.numero);
  const operadorOk = form.operador.trim().length > 0;
  const listo = modo === 'almacen' ? Boolean(elegido) : iccidOk && numeroOk && operadorOk;

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      let sim;
      if (modo === 'almacen') {
        sim = (
          await gestionFetch(`/sims/${elegido.id}/movimientos`, {
            method: 'POST',
            body: { tipo: 'ACTIVAR', equipo_id: equipo.id },
          })
        ).sim;
      } else {
        sim = await gestionFetch('/sims', {
          method: 'POST',
          body: {
            iccid: form.iccid,
            numero: form.numero,
            operador: form.operador.trim(),
            plan: form.plan.trim() || null,
            equipo_id: equipo?.id ?? null,
          },
        });
      }
      onHecho(sim);
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Dialog open={open} onClose={guardando ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>{equipo ? 'Asignar SIM al equipo' : 'Ingresar SIM al almacén'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {equipo && (
            <>
              <Typography variant="body2" color="text.secondary">
                Quedará activo en el equipo <b style={{ fontFamily: 'monospace' }}>{equipo.imei}</b>
                {equipo.placa ? ` · ${equipo.placa}` : ''}.
              </Typography>
              <ToggleButtonGroup
                exclusive
                size="small"
                fullWidth
                value={modo}
                onChange={(_, v) => v && setModo(v)}
              >
                <ToggleButton value="nuevo">Registrar SIM nuevo</ToggleButton>
                <ToggleButton value="almacen">Tomar del almacén</ToggleButton>
              </ToggleButtonGroup>
            </>
          )}

          {modo === 'almacen' ? (
            <Autocomplete
              options={disponibles}
              value={elegido}
              onChange={(_, v) => setElegido(v)}
              inputValue={busqueda}
              onInputChange={(_, v) => setBusqueda(v)}
              filterOptions={(x) => x}
              getOptionLabel={(s) => `${s.numero || ''} · ${s.operador} · ${s.iccid}`}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              noOptionsText="No hay SIM en el almacén con ese dato"
              renderInput={(p) => (
                <TextField {...p} label="SIM disponible (número o ICCID)" autoFocus />
              )}
            />
          ) : (
            <>
              <TextField
                label="ICCID"
                value={form.iccid}
                onChange={cambiar('iccid', 22)}
                required
                autoFocus
                error={Boolean(form.iccid) && !iccidOk}
                helperText={`Impreso en el chip, 18 a 22 dígitos (${form.iccid.length})`}
                slotProps={{
                  htmlInput: { inputMode: 'numeric', style: { fontFamily: 'monospace' } },
                }}
              />
              <TextField
                label="Número"
                value={form.numero}
                onChange={cambiar('numero', 15)}
                required
                error={Boolean(form.numero) && !numeroOk}
                helperText="Número de la línea, sin espacios (ej. 987654321)"
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
              />
              <Autocomplete
                freeSolo
                options={operadores}
                value={form.operador}
                onInputChange={(_, v) => setForm((f) => ({ ...f, operador: v }))}
                renderInput={(p) => <TextField {...p} label="Operador" required />}
              />
              <TextField
                label="Plan (opcional)"
                value={form.plan}
                onChange={cambiar('plan')}
                placeholder="Ej. Datos 1 GB"
              />
            </>
          )}

          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={guardando}>
          Cancelar
        </Button>
        <Button variant="contained" onClick={guardar} disabled={!listo || guardando}>
          {equipo ? 'Asignar' : 'Ingresar'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SimFormDialog;
