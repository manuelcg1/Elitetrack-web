import { useMediaQuery, Paper, Box, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import { useTheme } from '@mui/material/styles';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import LoginOrbit from './LoginOrbit';
import isotipoBlanco from '../resources/images/login/isotipo-blanco.svg';
import mascota from '../resources/images/login/mascota.mp4';

// ── Colores de la identidad visual EliteTrack ────────────────────────────────
export const BRAND = {
  green: '#39FF14',
  navy: '#0B1F33',
  gray: '#2A2E35',
  grayDark: '#1F2228',
};

const YEAR = new Date().getFullYear();

const FeatureItem = ({ icon: Icon, label }) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      gap: 1.25,
      p: '10px 12px',
      borderRadius: '12px',
      background: 'rgba(255,255,255,0.04)',
      border: '1px solid rgba(255,255,255,0.07)',
    }}
  >
    <Box
      sx={{
        width: 28,
        height: 28,
        borderRadius: '8px',
        background: 'rgba(57,255,20,0.12)',
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
      }}
    >
      <Icon sx={{ fontSize: 17, color: BRAND.green }} />
    </Box>
    <Typography sx={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.82)' }}>{label}</Typography>
  </Box>
);

const useStyles = makeStyles()((theme) => ({
  root: {
    display: 'flex',
    height: '100%',
    backgroundColor: theme.palette.background.default,
    [theme.breakpoints.down('sm')]: {
      flexDirection: 'column',
      overflowY: 'auto',
    },
  },

  // ── Panel de marca ─────────────────────────────────────────────────────────
  sidebar: {
    position: 'relative',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(3),
    padding: theme.spacing(4.5, 6),
    color: '#fff',
    background: `radial-gradient(900px 520px at 50% 38%, rgba(57,255,20,0.10), transparent 62%),
      linear-gradient(160deg, ${BRAND.gray} 0%, ${BRAND.grayDark} 55%, ${BRAND.navy} 130%)`,
    width: '47%',
    minWidth: 440,
    maxWidth: 680,
    [theme.breakpoints.down('md')]: {
      minWidth: 0,
      width: '44%',
      padding: theme.spacing(4),
    },
    [theme.breakpoints.down('sm')]: {
      width: '100%',
      flex: 'none',
      padding: theme.spacing(2.5),
      borderRadius: '0 0 28px 28px',
      alignItems: 'center',
    },
  },
  grid: {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    background: `linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px) 0 0/44px 44px,
      linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px) 0 0/44px 44px`,
    maskImage: 'radial-gradient(circle at 50% 40%, #000 25%, transparent 72%)',
  },
  watermark: {
    position: 'absolute',
    width: 520,
    right: -170,
    bottom: -190,
    opacity: 0.05,
    pointerEvents: 'none',
  },
  brandTop: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    [theme.breakpoints.down('sm')]: { justifyContent: 'center' },
  },
  wordmark: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    fontWeight: 900,
    letterSpacing: '0.04em',
    fontSize: 18,
    '& img': { width: 40, height: 40 },
    '& b': { color: BRAND.green },
  },
  live: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 7,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: BRAND.green,
    border: '1px solid rgba(57,255,20,0.3)',
    borderRadius: 999,
    padding: '5px 12px',
    '&::before': {
      content: '""',
      width: 7,
      height: 7,
      borderRadius: '50%',
      background: BRAND.green,
      animation: 'etPing 2s infinite',
    },
    [theme.breakpoints.down('sm')]: { display: 'none' },
  },
  hero: {
    position: 'relative',
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing(2.75),
    textAlign: 'center',
  },
  features: {
    position: 'relative',
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 10,
    [theme.breakpoints.down('lg')]: { gridTemplateColumns: '1fr' },
    [theme.breakpoints.down('sm')]: { display: 'none' },
  },
  footer: {
    position: 'relative',
    fontSize: 12,
    color: 'rgba(255,255,255,0.32)',
    [theme.breakpoints.down('sm')]: { display: 'none' },
  },

  // ── Mascota dentro del isotipo ─────────────────────────────────────────────
  orbit: {
    position: 'relative',
    width: 'min(330px, 34vh)',
    aspectRatio: '1',
    '& svg': { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' },
    '& .spin': { transformOrigin: '550px 530px', animation: 'etSpin 40s linear infinite' },
    '& .sweep': { transformOrigin: '550px 530px', animation: 'etSpin 6s linear infinite' },
    '@media (prefers-reduced-motion: reduce)': {
      '& .spin, & .sweep': { animation: 'none' },
    },
  },
  orbitGlow: {
    position: 'absolute',
    inset: '8%',
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(57,255,20,0.22), transparent 68%)',
    filter: 'blur(6px)',
  },
  disc: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: '58%',
    aspectRatio: '1',
    transform: 'translate(-50%, -50%)',
    borderRadius: '50%',
    overflow: 'hidden',
    background: '#EBEBEB',
    boxShadow: '0 0 0 3px rgba(57,255,20,0.85), 0 12px 40px rgba(0,0,0,0.45)',
    '& video': {
      position: 'absolute',
      left: '50%',
      top: 0,
      height: '112%',
      transform: 'translateX(-50%)',
    },
  },
  mobileOrbit: {
    display: 'flex',
    justifyContent: 'center',
    marginBottom: theme.spacing(1),
    '& > div': { width: 180 },
  },

  // ── Formulario ─────────────────────────────────────────────────────────────
  paper: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    flex: 1,
    borderRadius: 0,
    backgroundColor: theme.palette.background.paper,
    [theme.breakpoints.down('sm')]: {
      justifyContent: 'flex-start',
      flex: '1 0 auto',
      paddingTop: theme.spacing(2),
    },
  },
  form: {
    width: '100%',
    maxWidth: 440,
    padding: theme.spacing(4, 4.5),
    display: 'flex',
    flexDirection: 'column',
    [theme.breakpoints.down('sm')]: { padding: theme.spacing(0, 2.75, 3) },
  },
}));

const Mascot = ({ classes, color, sweepId, glow }) => (
  <div className={classes.orbit}>
    {glow && <div className={classes.orbitGlow} />}
    <LoginOrbit color={color} sweepId={sweepId} />
    <div className={classes.disc}>
      <video src={mascota} autoPlay muted loop playsInline />
    </div>
  </div>
);

const LoginLayout = ({ children }) => {
  const { classes } = useStyles();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));

  return (
    <main className={classes.root}>
      <div className={classes.sidebar}>
        <div className={classes.grid} />
        {!phone && <img className={classes.watermark} src={isotipoBlanco} alt="" />}

        <div className={classes.brandTop}>
          <div className={classes.wordmark}>
            <img src={isotipoBlanco} alt="" />
            <span>
              ELITE
              <b>TRACK</b>
            </span>
          </div>
          <span className={classes.live}>Sistema activo</span>
        </div>

        {!phone && (
          <div className={classes.hero}>
            <Mascot classes={classes} color="#FFFFFF" sweepId="etSweepDesktop" glow />
            <Typography
              component="h1"
              sx={{
                fontSize: { xs: '1.6rem', lg: '2.1rem' },
                fontWeight: 800,
                lineHeight: 1.1,
                letterSpacing: '-0.03em',
                maxWidth: 440,
              }}
            >
              Rastreo{' '}
              <Box component="span" sx={{ color: BRAND.green }}>
                inteligente
              </Box>{' '}
              para tu flota
            </Typography>
            <Typography sx={{ mt: -1.25, color: 'rgba(255,255,255,0.6)', maxWidth: 380 }}>
              Monitorea tus vehículos en tiempo real con tecnología GPS de punta.
            </Typography>
          </div>
        )}

        <div className={classes.features}>
          <FeatureItem icon={PlaceOutlinedIcon} label="Rastreo GPS en tiempo real" />
          <FeatureItem icon={NotificationsActiveOutlinedIcon} label="Alertas automáticas" />
          <FeatureItem icon={BarChartOutlinedIcon} label="Reportes detallados" />
          <FeatureItem icon={VerifiedUserOutlinedIcon} label="Geocercas" />
        </div>

        <div className={classes.footer}>© {YEAR} EliteTrack. Todos los derechos reservados.</div>
      </div>

      <Paper className={classes.paper} elevation={0}>
        <form className={classes.form} noValidate>
          {phone && (
            <div className={classes.mobileOrbit}>
              <Mascot
                classes={classes}
                color={theme.palette.mode === 'dark' ? '#FFFFFF' : BRAND.navy}
                sweepId="etSweepPhone"
              />
            </div>
          )}
          {children}
        </form>
      </Paper>

      <style>
        {`
        @keyframes etSpin { to { transform: rotate(360deg); } }
        @keyframes etPing {
          0% { box-shadow: 0 0 0 0 rgba(57,255,20,0.6); }
          70%, 100% { box-shadow: 0 0 0 8px rgba(57,255,20,0); }
        }
      `}
      </style>
    </main>
  );
};

export default LoginLayout;
