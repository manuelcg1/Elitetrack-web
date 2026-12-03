import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

const hasMenu = (user, key) => user.menuKeys?.includes(key) ?? user.administrator;

// Protege un grupo de rutas según los módulos del rol del usuario.
// keys: basta con tener uno. allow(pathname, user, hasMenu): excepciones puntuales.
const MenuRoute = ({ keys, allow }) => {
  const user = useSelector((state) => state.session.user);
  const { pathname } = useLocation();

  if (
    !user ||
    keys.some((key) => hasMenu(user, key)) ||
    allow?.(pathname, user, (key) => hasMenu(user, key))
  ) {
    return <Outlet />;
  }
  return <Navigate to="/" replace />;
};

export default MenuRoute;
