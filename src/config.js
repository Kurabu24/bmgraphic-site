'use strict';
// All settings come from environment variables (see .env.example).
// Secrets (API key, payment key, passwords) must NEVER be committed.

const env = process.env;

function bool(v, def = false) {
  if (v === undefined || v === '') return def;
  return ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());
}

// Social link: empty = default, "-" = hidden.
const social = (v, def) => (v === '-' ? '' : v || def);

const config = {
  env: env.NODE_ENV || 'development',
  port: parseInt(env.PORT || '3000', 10),
  baseUrl: (env.BASE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  dataDir: env.DATA_DIR || require('path').join(__dirname, '..', 'data'),
  sessionSecret: env.SESSION_SECRET || '',
  trustProxy: bool(env.TRUST_PROXY, true),

  realisaprint: {
    baseUrl: (env.REALISAPRINT_BASE_URL || 'https://www.realisaprint.com/api').replace(/\/$/, ''),
    shopId: env.REALISAPRINT_SHOP_ID || '',
    apiKey: env.REALISAPRINT_API_KEY || '',
    // Offline demo data instead of calling the real API.
    mock: bool(env.REALISAPRINT_MOCK, false),
    // Minimum delay between two calls of the same function (API limit: 15 s per IP and per function).
    minIntervalMs: parseInt(env.REALISAPRINT_MIN_INTERVAL_MS || '16500', 10),
    // Automatically send paid orders to Realisaprint (needs create_order access).
    autoOrder: bool(env.REALISAPRINT_AUTO_ORDER, false),
    controlFile: bool(env.REALISAPRINT_BAT, false),
    ftp: {
      host: env.REALISAPRINT_FTP_HOST || '',
      port: parseInt(env.REALISAPRINT_FTP_PORT || '21', 10),
      user: env.REALISAPRINT_FTP_USER || '',
      password: env.REALISAPRINT_FTP_PASSWORD || '',
      secure: bool(env.REALISAPRINT_FTP_SECURE, false),
      baseDir: env.REALISAPRINT_FTP_DIR || '/',
    },
    cacheHours: parseFloat(env.REALISAPRINT_CACHE_HOURS || '24'),
  },

  pricing: {
    multiplier: parseFloat(env.PRICE_MULTIPLIER || '2'),
    vatRate: parseFloat(env.VAT_RATE || '0.20'),
    // true = company is VAT-exempt (franchise en base, art. 293 B du CGI): no VAT shown or charged.
    vatExempt: bool(env.VAT_EXEMPT, false),
    shippingCountries: (env.SHIP_COUNTRIES || 'FR').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
  },

  payment: {
    provider: env.PAYMENT_PROVIDER || 'mollie', // mollie | demo
    mollieApiKey: env.MOLLIE_API_KEY || '',
  },

  mail: {
    host: env.SMTP_HOST || '',
    port: parseInt(env.SMTP_PORT || '587', 10),
    secure: bool(env.SMTP_SECURE, false),
    user: env.SMTP_USER || '',
    password: env.SMTP_PASSWORD || '',
    from: env.MAIL_FROM || 'BMGRAPHIC <commande@bmgraphic.fr>',
    adminTo: env.ADMIN_EMAIL || 'commande@bmgraphic.fr',
  },

  admin: {
    user: env.ADMIN_USER || 'admin',
    password: env.ADMIN_PASSWORD || '',
  },

  uploads: {
    maxFileMb: parseInt(env.MAX_UPLOAD_MB || '200', 10),
  },

  // Brand colours (hex). Empty = defaults from public/css/style.css.
  brand: {
    primary: env.BRAND_PRIMARY || '',
    primary2: env.BRAND_PRIMARY_2 || '',
    accent: env.BRAND_ACCENT || '',
    accentDark: env.BRAND_ACCENT_DARK || '',
    highlight: env.BRAND_HIGHLIGHT || '',
  },

  // Legal information shown on the legal pages and invoices.
  company: {
    name: env.COMPANY_NAME || 'BMGRAPHIC',
    legalForm: env.COMPANY_LEGAL_FORM || 'SAS (société par actions simplifiée)',
    capital: env.COMPANY_CAPITAL || '1 000 €',
    address: env.COMPANY_ADDRESS || '24 B rue Rabutin Chantal, 13009 Marseille, France',
    siret: env.COMPANY_SIRET || '921 654 455 00028',
    rcs: env.COMPANY_RCS || 'RCS Marseille 921 654 455',
    vatNumber: env.COMPANY_VAT || 'FR08921654455',
    director: env.COMPANY_DIRECTOR || 'Mehdi Bouzouidja, Président',
    email: env.COMPANY_EMAIL || 'commande@bmgraphic.fr',
    phone: env.COMPANY_PHONE || '',
    mediator: env.COMPANY_MEDIATOR || 'CM2C',
    // Consumer mediator (art. L612-1 and L641-1 Code de la consommation): shown on the site, CGV, order form, invoice and e-mail.
    mediation: {
      name: env.MEDIATOR_NAME || 'CM2C',
      address: env.MEDIATOR_ADDRESS || '49 rue de Ponthieu, 75008 Paris',
      phone: env.MEDIATOR_PHONE || '01 89 47 00 14',
      url: env.MEDIATOR_URL || 'https://www.cm2c.net/declarer-un-litige.php',
      email: env.MEDIATOR_EMAIL || 'litiges@cm2c.net',
    },
    host: env.HOST_INFO || 'DigitalOcean, LLC – 101 6th Avenue, New York, NY 10013, USA – www.digitalocean.com',
    iban: env.COMPANY_IBAN || '',
    hours: env.COMPANY_HOURS || '',
    facebook: social(env.SOCIAL_FACEBOOK, 'https://www.facebook.com/StudioBMgraphic/'),
    instagram: social(env.SOCIAL_INSTAGRAM, 'https://www.instagram.com/bm_graphic/'),
    whatsapp: social(env.SOCIAL_WHATSAPP, ''),
  },
};

if (!config.sessionSecret) {
  if (config.env === 'production') {
    throw new Error('SESSION_SECRET must be set in production');
  }
  config.sessionSecret = 'dev-only-insecure-secret';
}

module.exports = config;
