import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { hasMenuKey, screenForPath } from '../util/screens';

// Protege un grupo de rutas según los módulos y pantallas del rol del usuario.
// keys: basta con tener uno. allow(pathname, user, hasMenu): excepciones puntuales.
const MenuRoute = ({ keys, allow }) => {
  const user = useSelector((state) => state.session.user);
  const { pathname } = useLocation();

  if (!user) {
    return <Outlet />;
  }
  const hasMenu = (key) => hasMenuKey(user, key);
  const screen = screenForPath(pathname);
  if (allow?.(pathname, user, hasMenu) || (keys.some(hasMenu) && (!screen || hasMenu(screen)))) {
    return <Outlet />;
  }
  return <Navigate to="/" replace />;
};

export default MenuRoute;
