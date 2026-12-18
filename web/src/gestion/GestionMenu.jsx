import { List } from '@mui/material';
import InventoryIcon from '@mui/icons-material/Inventory2';
import SimCardIcon from '@mui/icons-material/SimCard';
import { useLocation } from 'react-router-dom';
import MenuItem from '../common/components/MenuItem';

/**
 * Menú lateral de la sección Gestión.
 * Aquí se sumarán Documentos y Facturación cuando existan.
 */
const GestionMenu = () => {
  const location = useLocation();

  return (
    <List>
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
    </List>
  );
};

export default GestionMenu;
