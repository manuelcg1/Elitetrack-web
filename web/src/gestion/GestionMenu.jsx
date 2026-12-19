import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import SimCardIcon from '@mui/icons-material/SimCard';
import DescriptionIcon from '@mui/icons-material/Description';
import SideMenu from '../common/components/SideMenu';
import { useMenuAccess } from '../common/util/permissions';
import { COMPACT_DESKTOP_DRAWER_WIDTH } from '../common/theme/navigation';
import { obtenerYo } from './inventario/gestionApi';

/**
 * Menú lateral de Gestión. Cada pantalla depende del rol de Traccar (Roles y permisos)
 * y, además, de la API de gestión: un usuario de cliente solo ve Documentos.
 */
const GestionMenu = () => {
  const location = useLocation();
  const [yo, setYo] = useState(null);
  const verInventario = useMenuAccess('gestion.inventario');
  const verSim = useMenuAccess('gestion.sim');
  const verDocumentos = useMenuAccess('gestion.documentos');

  useEffect(() => {
    obtenerYo()
      .then(setYo)
      .catch(() => {});
  }, []);

  const interno = yo && !yo.es_cliente;
  const item = (key, title, link, icon) => ({
    key,
    title,
    link,
    icon,
    selected: location.pathname.startsWith(link),
  });

  const sections = [
    {
      key: 'gestion',
      items: [
        interno &&
          verInventario &&
          item('inventario', 'Inventario GPS', '/gestion/inventario', <Inventory2Icon />),
        interno && verSim && item('sim', 'Líneas SIM', '/gestion/sim', <SimCardIcon />),
        yo &&
          verDocumentos &&
          item('documentos', 'Documentos', '/gestion/documentos', <DescriptionIcon />),
      ].filter(Boolean),
    },
  ];

  return <SideMenu sections={sections} />;
};

GestionMenu.desktopDrawerWidth = COMPACT_DESKTOP_DRAWER_WIDTH;
GestionMenu.compactDesktopMenu = true;
GestionMenu.icon = Inventory2Icon;

export default GestionMenu;
