import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Navigate } from 'react-router-dom';
import { Alert, Box, CircularProgress } from '@mui/material';
import { obtenerYo } from './inventario/gestionApi';
import { firstGestionPath } from '../common/util/screens';

/** Entrada a /gestion: lleva a la primera pantalla que el usuario puede ver. */
const GestionInicio = () => {
  const user = useSelector((state) => state.session.user);
  const [yo, setYo] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    obtenerYo()
      .then(setYo)
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <Alert severity="error" sx={{ m: 2 }}>
        {error}
      </Alert>
    );
  }
  if (!yo) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', pt: 8 }}>
        <CircularProgress size={32} />
      </Box>
    );
  }
  return <Navigate to={firstGestionPath(user, yo.es_cliente) || '/'} replace />;
};

export default GestionInicio;
