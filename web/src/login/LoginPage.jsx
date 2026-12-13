import { useEffect, useRef, useState } from 'react';
import {
  Select,
  MenuItem,
  FormControl,
  Button,
  TextField,
  Link,
  Snackbar,
  IconButton,
  Tooltip,
  InputAdornment,
  Box,
  Typography,
  Divider,
  CircularProgress,
} from '@mui/material';
import CountryFlag from 'react-country-flag';
import { makeStyles } from 'tss-react/mui';
import CloseIcon from '@mui/icons-material/Close';
import VpnLockIcon from '@mui/icons-material/VpnLock';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import MailOutlinedIcon from '@mui/icons-material/MailOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { sessionActions } from '../store';
import { useLocalization, useTranslation } from '../common/components/LocalizationProvider';
import LoginLayout, { BRAND } from './LoginLayout';
import isotipoNavy from '../resources/images/login/isotipo-navy.svg';
import isotipoBlanco from '../resources/images/login/isotipo-blanco.svg';
import usePersistedState from '../common/util/usePersistedState';
import {
  generateLoginToken,
  handleLoginTokenListeners,
  nativeEnvironment,
  nativePostMessage,
} from '../common/components/NativeInterface';
import { useCatch } from '../reactHelper';
import QrCodeDialog from '../common/components/QrCodeDialog';
import fetchOrThrow from '../common/util/fetchOrThrow';

const YEAR = new Date().getFullYear();

const useStyles = makeStyles()((theme) => {
  const ink = theme.palette.mode === 'dark' ? '#FFFFFF' : BRAND.navy;
  return {
    // Controles flotantes (idioma, QR, servidor)
    options: {
      position: 'fixed',
      top: theme.spacing(2),
      right: theme.spacing(2),
      display: 'flex',
      flexDirection: 'row',
      gap: theme.spacing(1),
      zIndex: 10,
      [theme.breakpoints.down('sm')]: {
        '& .MuiIconButton-root': { color: '#FFFFFF' },
      },
    },

    // Isotipo + título
    head: {
      display: 'flex',
      alignItems: 'center',
      gap: theme.spacing(1.75),
      marginBottom: theme.spacing(3),
      [theme.breakpoints.down('sm')]: {
        justifyContent: 'center',
        textAlign: 'center',
        marginBottom: theme.spacing(2.5),
      },
    },
    headLogo: {
      width: 54,
      height: 54,
      [theme.breakpoints.down('sm')]: { display: 'none' },
    },
    title: {
      fontSize: '1.6rem',
      fontWeight: 800,
      letterSpacing: '-0.02em',
      lineHeight: 1.15,
      color: ink,
      [theme.breakpoints.down('sm')]: { fontSize: '1.4rem' },
    },
    tagline: {
      fontSize: '0.875rem',
      color: theme.palette.text.secondary,
    },

    // Campos del formulario
    fields: {
      display: 'flex',
      flexDirection: 'column',
      gap: theme.spacing(2),
      marginBottom: theme.spacing(1),
      '& .MuiOutlinedInput-root': {
        borderRadius: 14,
        transition: 'box-shadow 0.15s',
        '&.Mui-focused': { boxShadow: '0 0 0 4px rgba(57,255,20,0.25)' },
        '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: ink, borderWidth: 1.5 },
        '&.Mui-error.Mui-focused': { boxShadow: '0 0 0 4px rgba(239,68,68,0.12)' },
        '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.error.main },
      },
      '& .MuiInputLabel-root.Mui-focused:not(.Mui-error)': { color: ink, fontWeight: 600 },
      '& .MuiInputAdornment-positionStart': { color: theme.palette.text.secondary },
    },

    resetRow: {
      display: 'flex',
      justifyContent: 'flex-end',
      marginTop: theme.spacing(-0.5),
    },

    // Botón principal
    submitButton: {
      height: 52,
      fontSize: '0.95rem',
      fontWeight: 800,
      letterSpacing: '0.01em',
      textTransform: 'none',
      background: BRAND.green,
      color: BRAND.navy,
      borderRadius: 14,
      boxShadow: '0 10px 24px rgba(57,255,20,0.30)',
      marginTop: theme.spacing(0.5),
      '&:hover': {
        background: BRAND.green,
        filter: 'brightness(1.05)',
        boxShadow: '0 12px 28px rgba(57,255,20,0.40)',
      },
      '&:disabled': {
        background: theme.palette.mode === 'dark' ? 'rgba(57,255,20,0.12)' : '#E3F9DC',
        color: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.35)' : '#7A8796',
        boxShadow: 'none',
      },
    },

    // Botón OpenID
    openIdButton: {
      height: 48,
      borderRadius: 14,
      borderWidth: '1.5px',
      borderColor: theme.palette.divider,
      color: ink,
      fontWeight: 700,
      textTransform: 'none',
      '&:hover': { borderWidth: '1.5px', borderColor: ink, background: 'transparent' },
    },

    // Links de registro / reset
    linksRow: {
      display: 'flex',
      justifyContent: 'center',
      gap: theme.spacing(3),
      marginTop: theme.spacing(2),
    },
    link: {
      cursor: 'pointer',
      fontSize: '0.82rem',
      fontWeight: 700,
      color: ink,
      borderBottom: `2px solid ${BRAND.green}`,
      '&:hover': { background: 'rgba(57,255,20,0.15)' },
    },
    dividerLabel: {
      fontSize: '0.75rem',
      color: theme.palette.text.secondary,
      padding: theme.spacing(0, 1.5),
    },
    legal: {
      textAlign: 'center',
      fontSize: '0.75rem',
      color: theme.palette.text.secondary,
      marginTop: theme.spacing(3),
    },
    flag: { marginRight: theme.spacing(1) },
  };
});

const LoginPage = () => {
  const { classes, theme } = useStyles();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const t = useTranslation();

  const { languages, language, setLocalLanguage } = useLocalization();
  const languageList = Object.entries(languages).map(([code, val]) => ({
    code,
    country: val.country,
    name: val.name,
  }));

  const [failed, setFailed] = useState(false);
  const [email, setEmail] = usePersistedState('loginEmail', '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showServerTooltip, setShowServerTooltip] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [codeEnabled, setCodeEnabled] = useState(false);
  const [announcementShown, setAnnouncementShown] = useState(false);
  const [loading, setLoading] = useState(false);
  const fieldsRef = useRef(null);

  const registrationEnabled = useSelector((state) => state.session.server.registration);
  const languageEnabled = useSelector((state) => {
    const { attributes } = state.session.server;
    return !attributes.language && !attributes['ui.disableLoginLanguage'];
  });
  const changeEnabled = useSelector((state) => !state.session.server.attributes.disableChange);
  const emailEnabled = useSelector((state) => state.session.server.emailEnabled);
  const openIdEnabled = useSelector((state) => state.session.server.openIdEnabled);
  const openIdForced = useSelector(
    (state) => state.session.server.openIdEnabled && state.session.server.openIdForce,
  );
  const announcement = useSelector((state) => state.session.server.announcement);

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handlePasswordLogin = async (event) => {
    event.preventDefault();
    setFailed(false);
    setLoading(true);
    try {
      const query = `email=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}`;
      const body = code.length ? `${query}&code=${code}` : query;
      const response = await fetch('/api/session', {
        method: 'POST',
        body: new URLSearchParams(body),
      });
      if (response.ok) {
        const user = await response.json();
        generateLoginToken();
        dispatch(sessionActions.updateUser(user));
        const target = window.sessionStorage.getItem('postLogin') || '/';
        window.sessionStorage.removeItem('postLogin');
        navigate(target, { replace: true });
      } else if (response.status === 401 && response.headers.get('WWW-Authenticate') === 'TOTP') {
        setCodeEnabled(true);
      } else {
        throw Error(await response.text());
      }
    } catch {
      setFailed(true);
      setPassword('');
      fieldsRef.current?.animate(
        [0, -6, 6, -6, 6, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 350 },
      );
    } finally {
      setLoading(false);
    }
  };

  const handleTokenLogin = useCatch(async (token) => {
    const response = await fetchOrThrow(`/api/session?token=${encodeURIComponent(token)}`);
    const user = await response.json();
    dispatch(sessionActions.updateUser(user));
    navigate('/');
  });

  const handleOpenIdLogin = () => {
    document.location = '/api/session/openid/auth';
  };

  // ── Effects ───────────────────────────────────────────────────────────────
  useEffect(() => nativePostMessage('authentication'), []);

  useEffect(() => {
    const listener = (token) => handleTokenLogin(token);
    handleLoginTokenListeners.add(listener);
    return () => handleLoginTokenListeners.delete(listener);
  }, []);

  useEffect(() => {
    if (window.localStorage.getItem('hostname') !== window.location.hostname) {
      window.localStorage.setItem('hostname', window.location.hostname);
      setShowServerTooltip(true);
    }
  }, []);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <LoginLayout>
      {/* Controles flotantes: idioma, QR, servidor */}
      <div className={classes.options}>
        {nativeEnvironment && changeEnabled && (
          <IconButton color="primary" onClick={() => navigate('/change-server')}>
            <Tooltip
              title={`${t('settingsServer')}: ${window.location.hostname}`}
              open={showServerTooltip}
              arrow
            >
              <VpnLockIcon />
            </Tooltip>
          </IconButton>
        )}
        {!nativeEnvironment && (
          <IconButton color="primary" onClick={() => setShowQr(true)}>
            <QrCode2Icon />
          </IconButton>
        )}
        {languageEnabled && (
          <FormControl size="small">
            <Select value={language} onChange={(e) => setLocalLanguage(e.target.value)}>
              {languageList.map((it) => (
                <MenuItem key={it.code} value={it.code}>
                  <span className={classes.flag}>
                    <CountryFlag countryCode={it.country} svg />
                  </span>
                  {it.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
      </div>

      {/* Isotipo + título */}
      <div className={classes.head}>
        <img
          className={classes.headLogo}
          src={theme.palette.mode === 'dark' ? isotipoBlanco : isotipoNavy}
          alt="EliteTrack"
        />
        <div>
          <Typography component="h2" className={classes.title}>
            Iniciar sesión
          </Typography>
          <Typography className={classes.tagline}>Sistema de rastreo GPS</Typography>
        </div>
      </div>

      {/* Campos del formulario */}
      {!openIdForced && (
        <div ref={fieldsRef} className={classes.fields}>
          <TextField
            required
            error={failed}
            label={t('userEmail')}
            name="email"
            value={email}
            autoComplete="email"
            autoFocus={!email}
            onChange={(e) => setEmail(e.target.value)}
            helperText={failed && t('loginFailed')}
            fullWidth
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <MailOutlinedIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <TextField
            required
            error={failed}
            label={t('userPassword')}
            name="password"
            value={password}
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            autoFocus={!!email}
            onChange={(e) => setPassword(e.target.value)}
            fullWidth
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <LockOutlinedIcon fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowPassword((prev) => !prev)}
                      edge="end"
                      size="small"
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
          {codeEnabled && (
            <TextField
              required
              error={failed}
              label={t('loginTotpCode')}
              name="code"
              value={code}
              type="number"
              onChange={(e) => setCode(e.target.value)}
              fullWidth
            />
          )}
          {emailEnabled && (
            <div className={classes.resetRow}>
              <Link
                onClick={() => navigate('/reset-password')}
                className={classes.link}
                underline="none"
              >
                {t('loginReset')}
              </Link>
            </div>
          )}
          <Button
            onClick={handlePasswordLogin}
            type="submit"
            variant="contained"
            disableElevation
            fullWidth
            className={classes.submitButton}
            disabled={loading || !email || !password || (codeEnabled && !code)}
            startIcon={loading && <CircularProgress size={18} sx={{ color: 'inherit' }} />}
          >
            {loading ? 'Ingresando…' : 'Ingresar'}
          </Button>
        </div>
      )}

      {/* Separador OpenID */}
      {openIdEnabled && !openIdForced && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, my: 1 }}>
          <Divider sx={{ flex: 1 }} />
          <Typography className={classes.dividerLabel}>o</Typography>
          <Divider sx={{ flex: 1 }} />
        </Box>
      )}

      {openIdEnabled && (
        <Button
          onClick={handleOpenIdLogin}
          variant="outlined"
          color="primary"
          fullWidth
          className={classes.openIdButton}
        >
          {t('loginOpenId')}
        </Button>
      )}

      {/* Links registro / reset */}
      {!openIdForced && registrationEnabled && (
        <div className={classes.linksRow}>
          <Link onClick={() => navigate('/register')} className={classes.link} underline="none">
            {t('loginRegister')}
          </Link>
        </div>
      )}

      <Typography className={classes.legal}>© {YEAR} EliteTrack</Typography>

      <QrCodeDialog open={showQr} onClose={() => setShowQr(false)} />

      <Snackbar
        open={!!announcement && !announcementShown}
        message={announcement}
        action={
          <IconButton
            size="small"
            color="inherit"
            onClick={() => setAnnouncementShown(true)}
            aria-label="Cerrar anuncio"
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        }
      />
    </LoginLayout>
  );
};

export default LoginPage;
