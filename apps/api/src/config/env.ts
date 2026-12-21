import 'dotenv/config';

export interface Env {
  nodeEnv: string;
  isProd: boolean;
  port: number;
  databaseUrl: string;
  webOrigins: string[];
  publicWebUrl?: string;
  trustProxy: number;
  jwtAccessSecret: string;
  appSecret: string;
  accessTtlSeconds: number;
  refreshTtlDays: number;
  smsDriver: 'console' | 'http';
  devExposeOtp: boolean;
  uploadDir: string;
  swaggerEnabled: boolean;
  throttleDisabled: boolean;
  chromePath?: string;
}

let cached: Env | undefined;

const bool = (v: string | undefined, d: boolean) =>
  v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
const int = (v: string | undefined, d: number) => {
  if (v === undefined || v === '') return d;
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

export function getEnv(): Env {
  if (cached) return cached;
  const e = process.env;
  const missing = ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'APP_SECRET'].filter((k) => !e[k]);
  if (missing.length) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. Set them in Heroku Config Vars or in apps/api/.env for local development.`,
    );
  }
  const nodeEnv = e.NODE_ENV ?? 'development';
  const isProd = nodeEnv === 'production';
  const env: Env = {
    nodeEnv,
    isProd,
    port: int(e.API_PORT ?? e.PORT, 4000),
    databaseUrl: e.DATABASE_URL!,
    webOrigins: (e.WEB_ORIGINS ?? 'http://localhost:3000').split(',').map((s) => s.trim()).filter(Boolean),
    publicWebUrl: e.PUBLIC_WEB_URL || undefined,
    trustProxy: int(e.TRUST_PROXY, 0),
    jwtAccessSecret: e.JWT_ACCESS_SECRET!,
    appSecret: e.APP_SECRET!,
    accessTtlSeconds: int(e.ACCESS_TOKEN_TTL_SECONDS, 900),
    refreshTtlDays: int(e.REFRESH_TOKEN_TTL_DAYS, 30),
    smsDriver: e.SMS_DRIVER === 'http' ? 'http' : 'console',
    devExposeOtp: bool(e.DEV_EXPOSE_OTP, !isProd),
    uploadDir: e.UPLOAD_DIR ?? './uploads',
    swaggerEnabled: bool(e.SWAGGER_ENABLED, !isProd),
    throttleDisabled: bool(e.THROTTLE_DISABLED, false),
    chromePath: e.CHROME_PATH || undefined,
  };
  if (isProd) {
    const weak = (s: string) => s.length < 32 || /change-me/i.test(s);
    if (weak(env.jwtAccessSecret) || weak(env.appSecret)) {
      throw new Error('JWT_ACCESS_SECRET and APP_SECRET must be random strings of at least 32 characters in production');
    }
    if (env.devExposeOtp) throw new Error('DEV_EXPOSE_OTP must be false in production');
  }
  cached = env;
  return env;
}

export function resetEnvCache() {
  cached = undefined;
}
