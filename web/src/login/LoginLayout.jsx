import { Paper, Box, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import isotipoBlanco from '../resources/images/login/isotipo-blanco.svg';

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
      padding: theme.spacing(4.25, 2.75, 3.75),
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
  brandTop: {
    position: 'relative',
    display: 'flex',
    justifyContent: 'flex-end',
    [theme.breakpoints.down('sm')]: { display: 'none' },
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
    '@media (prefers-reduced-motion: reduce)': { '&::before': { animation: 'none' } },
    '&::before': {
      content: '""',
      width: 7,
      height: 7,
      borderRadius: '50%',
      background: BRAND.green,
      animation: 'etPing 2s infinite',
    },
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
    [theme.breakpoints.down('md')]: {
      gridTemplateColumns: '1fr',
      '@media (max-height: 820px)': { display: 'none' },
    },
    '@media (max-height: 640px)': { display: 'none' },
    [theme.breakpoints.down('sm')]: { display: 'none' },
  },
  footer: {
    position: 'relative',
    fontSize: 12,
    color: 'rgba(255,255,255,0.32)',
    [theme.breakpoints.down('sm')]: { display: 'none' },
  },

  // ── Logo y mensaje ─────────────────────────────────────────────────────────
  logo: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 14,
    '& img': {
      width: 'min(230px, 28vh)',
      aspectRatio: '1',
      [theme.breakpoints.down('sm')]: { width: 120 },
    },
  },
  brandName: {
    fontSize: 30,
    fontWeight: 800,
    letterSpacing: '0.14em',
    marginRight: '-0.14em',
    lineHeight: 1,
    '& b': { color: BRAND.green, fontWeight: 'inherit' },
    [theme.breakpoints.down('sm')]: { fontSize: 22 },
  },
  rule: {
    width: 56,
    height: 2,
    background: BRAND.green,
    [theme.breakpoints.down('sm')]: { display: 'none' },
  },
  headline: {
    fontSize: '1.56rem',
    fontWeight: 500,
    lineHeight: 1.3,
    maxWidth: 440,
    textWrap: 'balance',
    [theme.breakpoints.down('lg')]: { fontSize: '1.35rem' },
    [theme.breakpoints.down('sm')]: { display: 'none' },
  },
  subline: {
    marginTop: theme.spacing(-1.25),
    fontSize: '0.94rem',
    color: 'rgba(255,255,255,0.62)',
    maxWidth: 400,
    textWrap: 'balance',
    [theme.breakpoints.down('sm')]: { display: 'none' },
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
      paddingTop: theme.spacing(3.5),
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

const LoginLayout = ({ children }) => {
  const { classes } = useStyles();

  return (
    <main className={classes.root}>
      <div className={classes.sidebar}>
        <div className={classes.grid} />

        <div className={classes.brandTop}>
          <span className={classes.live}>Sistema activo</span>
        </div>

        <div className={classes.hero}>
          <div className={classes.logo}>
            <img src={isotipoBlanco} alt="" />
            <div className={classes.brandName}>
              ELITE
              <b>TRACK</b>
            </div>
          </div>
          <div className={classes.rule} />
          <Typography component="h1" className={classes.headline}>
            Plataforma de gestión y monitoreo de flotas
          </Typography>
          <Typography className={classes.subline}>
            Supervisión vehicular por GPS en tiempo real.
          </Typography>
        </div>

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
          {children}
        </form>
      </Paper>

      <style>
        {`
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
