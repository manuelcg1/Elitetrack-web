import { useEffect, useState } from 'react';
import { List } from '@mui/material';
import InventoryIcon from '@mui/icons-material/Inventory2';
import SimCardIcon from '@mui/icons-material/SimCard';
import DescriptionIcon from '@mui/icons-material/Description';
import { useLocation } from 'react-router-dom';
import MenuItem from '../common/components/MenuItem';
import { obtenerYo } from './inventario/gestionApi';

/**
 * Menú lateral de la sección Gestión.
 * El personal de EliteTrack ve todo; un usuario de cliente solo ve Documentos.
 */
const GestionMenu = () => {
  const location = useLocation();
  const [yo, setYo] = useState(null);

  useEffect(() => {
    obtenerYo()
      .then(setYo)
      .catch(() => {});
  }, []);

  const interno = yo && !yo.es_cliente;

  return (
    <List>
      {interno && (
        <>
          <MenuItem
            title="Inventario GPS"
            link="/gestion/inventario"
            icon={<InventoryIcon />}
            selected={location.pathname.startsWith('/gestion/inventario')}
          />
          <MenuItem
            title="Líneas SIM"
            link="/gestion/sim"
            icon={<SimCardIcon />}
            selected={location.pathname.startsWith('/gestion/sim')}
          />
        </>
      )}
      {yo && (
        <MenuItem
          title="Documentos"
          link="/gestion/documentos"
          icon={<DescriptionIcon />}
          selected={location.pathname.startsWith('/gestion/documentos')}
        />
      )}
    </List>
  );
};

export default GestionMenu;
