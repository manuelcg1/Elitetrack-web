import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import { gestionFetch, query } from './gestionApi';
import { ESTADOS, MOVIMIENTOS } from './estados';

/**
 * Registrar movimiento. Las opciones vienen de la API (movimientos-permitidos):
 * solo se ofrece lo que el estado actual y el rol del usuario permiten, con los
 * campos que cada movimiento exige. Las reglas finales las valida la base.
 */
const MovimientoDialog = ({ open, equipo, opciones, onClose, onHecho }) => {
  const [tipo, setTipo] = useState('');
  const [vehiculo, setVehiculo] = useState(null);
  const [busquedaPlaca, setBusquedaPlaca] = useState('');
  const [vehiculos, setVehiculos] = useState([]);
  const [tecnicos, setTecnicos] = useState([]);
  const [tecnicoId, setTecnicoId] = useState('');
  const [motivo, setMotivo] = useState('');
  const [ocurrido, setOcurrido] = useState('');
  const [archivo, setArchivo] = useState(null);
  const [nuevoVehiculo, setNuevoVehiculo] = useState(null); // {placa, clienteId} al crear uno
  const [clientes, setClientes] = useState([]);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const opcion = useMemo(() => opciones.find((o) => o.tipo === tipo), [opciones, tipo]);

  useEffect(() => {
    if (!open) return;
    setTipo(opciones.find((o) => o.permitido)?.tipo || '');
    setVehiculo(null);
    setBusquedaPlaca('');
    setTecnicoId('');
    setMotivo('');
    setOcurrido('');
    setArchivo(null);
    setNuevoVehiculo(null);
    setError(null);
    gestionFetch('/tecnicos')
      .then(setTecnicos)
      .catch(() => {});
  }, [open, opciones]);

  // Placas para el selector: al instalar o trasladar, solo las que no tienen equipo
  useEffect(() => {
    if (!open || !opcion?.requiere_vehiculo) return undefined;
    const t = setTimeout(() => {
      gestionFetch(
        `/vehiculos${query({
          q: busquedaPlaca || undefined,
          sin_equipo: ['INSTALAR', 'TRASLADO'].includes(tipo) ? 'true' : undefined,
          cliente_id: equipo?.propietario === 'CLIENTE' ? equipo.cliente_propietario_id : undefined,
        })}`,
      )
        .then(setVehiculos)
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [open, opcion, tipo, busquedaPlaca, equipo]);

  const abrirNuevoVehiculo = async () => {
    setNuevoVehiculo({ placa: busquedaPlaca.toUpperCase(), clienteId: '' });
    if (!clientes.length) {
      gestionFetch('/clientes')
        .then(setClientes)
        .catch((e) => setError(e.message));
    }
  };

  const crearVehiculo = async () => {
    setError(null);
    try {
      const v = await gestionFetch('/vehiculos', {
        method: 'POST',
        body: { placa: nuevoVehiculo.placa, cliente_id: Number(nuevoVehiculo.clienteId) },
      });
      const cliente = clientes.find((c) => c.id === v.cliente_id);
      setVehiculo({ ...v, cliente: cliente?.razon_social });
      setNuevoVehiculo(null);
    } catch (e) {
      setError(e.message);
    }
  };

  const faltaAlgo =
    !opcion ||
    !opcion.permitido ||
    (opcion.requiere_vehiculo && !vehiculo) ||
    (opcion.requiere_tecnico && !tecnicoId) ||
    (opcion.requiere_motivo && !motivo.trim());

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    try {
      const resultado = await gestionFetch(`/equipos/${equipo.id}/movimientos`, {
        method: 'POST',
        body: {
          tipo,
          vehiculo_id: opcion.requiere_vehiculo ? vehiculo.id : null,
          tecnico_id: tecnicoId ? Number(tecnicoId) : null,
          motivo: motivo.trim() || null,
          anula_movimiento_id: opcion.anula_movimiento_id ?? null,
          ocurrido_at: ocurrido ? new Date(ocurrido).toISOString() : null,
        },
      });
      if (archivo) {
        const form = new FormData();
        form.append('archivo', archivo);
        try {
          await gestionFetch(`/movimientos/${resultado.movimiento.id}/evidencias`, {
            method: 'POST',
            form,
          });
        } catch (e) {
          onHecho(resultado, `Movimiento registrado, pero la foto no se pudo subir: ${e.message}`);
          return;
        }
      }
      onHecho(resultado);
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  const destino = opcion?.estado_destino && ESTADOS[opcion.estado_destino]?.label;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>
        Registrar movimiento
        <Typography variant="body2" color="text.secondary">
          {equipo?.imei} · {ESTADOS[equipo?.estado]?.label}
          {equipo?.placa ? ` · ${equipo.placa}` : ''}
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}

          <TextField
            select
            label="Movimiento"
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
          >
            {opciones.map((o) => (
              <MenuItem key={o.tipo} value={o.tipo} disabled={!o.permitido}>
                {MOVIMIENTOS[o.tipo] || o.tipo}
                {!o.permitido && ' (requiere administrador)'}
              </MenuItem>
            ))}
          </TextField>
          {opcion && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: -1 }}>
              {opcion.descripcion}
              {destino ? ` · Queda en: ${destino}` : ''}
            </Typography>
          )}

          {opcion?.requiere_vehiculo && !nuevoVehiculo && (
            <Box>
              <Autocomplete
                options={vehiculos}
                value={vehiculo}
                onChange={(_, v) => setVehiculo(v)}
                inputValue={busquedaPlaca}
                onInputChange={(_, v) => setBusquedaPlaca(v)}
                getOptionLabel={(v) => `${v.placa}${v.cliente ? ` · ${v.cliente}` : ''}`}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                noOptionsText="No hay placas disponibles con ese texto"
                renderInput={(params) => <TextField {...params} label="Placa" required />}
              />
              <Button size="small" sx={{ mt: 0.5 }} onClick={abrirNuevoVehiculo}>
                + Registrar placa nueva
              </Button>
            </Box>
          )}

          {nuevoVehiculo && (
            <Stack direction="row" spacing={1} alignItems="flex-start">
              <TextField
                label="Placa nueva"
                value={nuevoVehiculo.placa}
                onChange={(e) =>
                  setNuevoVehiculo((n) => ({ ...n, placa: e.target.value.toUpperCase() }))
                }
                sx={{ width: 140 }}
              />
              <TextField
                select
                label="Cliente"
                value={nuevoVehiculo.clienteId}
                onChange={(e) => setNuevoVehiculo((n) => ({ ...n, clienteId: e.target.value }))}
                sx={{ flex: 1 }}
              >
                {clientes.map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    {c.razon_social}
                  </MenuItem>
                ))}
              </TextField>
              <Button
                variant="outlined"
                onClick={crearVehiculo}
                disabled={!nuevoVehiculo.placa || !nuevoVehiculo.clienteId}
                sx={{ height: 56 }}
              >
                Crear
              </Button>
              <Button onClick={() => setNuevoVehiculo(null)} sx={{ height: 56 }}>
                Volver
              </Button>
            </Stack>
          )}

          {opcion?.requiere_tecnico && (
            <TextField
              select
              label="Técnico"
              value={tecnicoId}
              onChange={(e) => setTecnicoId(e.target.value)}
              required
            >
              {tecnicos.map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.nombre}
                </MenuItem>
              ))}
            </TextField>
          )}

          {opcion && (
            <TextField
              label={opcion.requiere_motivo ? 'Motivo' : 'Observación'}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              required={opcion.requiere_motivo}
              multiline
              minRows={2}
            />
          )}

          {opcion && tipo !== 'ANULACION' && (
            <TextField
              type="datetime-local"
              label="Fecha y hora del hecho"
              helperText="Déjelo vacío si fue ahora"
              value={ocurrido}
              onChange={(e) => setOcurrido(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          )}

          {opcion && (
            <Button
              component="label"
              variant="text"
              startIcon={<AttachFileIcon />}
              sx={{ alignSelf: 'flex-start' }}
            >
              {archivo ? archivo.name : 'Adjuntar foto o acta (opcional)'}
              <input
                hidden
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setArchivo(e.target.files?.[0] || null)}
              />
            </Button>
          )}

          {tipo === 'INSTALAR' && (
            <Alert severity="info">
              Al guardar, el dispositivo toma la placa como nombre y pasa al grupo del cliente en
              Traccar. Con la primera trama se verifica sola: fix GPS, alimentación e ignición.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button
          variant="contained"
          color={tipo === 'BAJA' || tipo === 'ANULACION' ? 'error' : 'primary'}
          onClick={guardar}
          disabled={faltaAlgo || guardando || Boolean(nuevoVehiculo)}
        >
          Guardar movimiento
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default MovimientoDialog;
