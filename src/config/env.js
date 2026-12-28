// ─── Environment Configuration ────────────────────────────────────────────────
// Switch APP_ENV to 'staging' for staging builds, 'live' for production.
const APP_ENV = 'live'; // 'live' | 'staging'

const ENV = {
  live: {
    BASE_URL:       'https://meta.oxyglobal.tech/api',
    MARKETING_URL:  'https://meta.oxyglobal.tech/api',
  },
  staging: {
    BASE_URL:       'https://api.182.18.139.198.nip.io/api',
    MARKETING_URL:  'https://api.182.18.139.198.nip.io/api',
  },
};

const config = ENV[APP_ENV];
export default config;
