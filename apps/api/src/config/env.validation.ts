// Valida las variables de entorno al arrancar. Si algo falta o es inválido,
// la API no inicia y muestra un mensaje claro.
const truthy = (value: unknown, fallback: boolean): boolean => {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
};

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const errors: string[] = [];

  const text = (key: string, fallback = ''): string =>
    String(config[key] ?? fallback).trim();

  const integer = (
    key: string,
    fallback: number,
    min: number,
    max: number,
  ): number => {
    const value = Number(config[key] ?? fallback);
    if (!Number.isInteger(value) || value < min || value > max) {
      errors.push(`${key} debe ser un número entero entre ${min} y ${max}`);
    }
    return value;
  };

  const nodeEnv = text('NODE_ENV', 'development');
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    errors.push('NODE_ENV debe ser development, test o production');
  }
  const port = integer('PORT', 3000, 1, 65535);

  const databaseUrl = text('DATABASE_URL');
  if (databaseUrl === '') {
    errors.push('DATABASE_URL es obligatoria');
  } else if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    errors.push('DATABASE_URL debe empezar por postgresql://');
  }

  const jwtSecret = text('JWT_ACCESS_SECRET');
  if (jwtSecret.length < 32) {
    errors.push('JWT_ACCESS_SECRET debe tener al menos 32 caracteres');
  }
  const accessTtl = integer('JWT_ACCESS_TTL_SECONDS', 900, 60, 86400);
  const refreshDays = integer('REFRESH_TOKEN_TTL_DAYS', 30, 1, 365);

  const emailProvider = text('EMAIL_PROVIDER', 'console');
  if (!['console', 'resend'].includes(emailProvider)) {
    errors.push('EMAIL_PROVIDER debe ser console o resend');
  }
  if (emailProvider === 'console' && nodeEnv === 'production') {
    errors.push('EMAIL_PROVIDER=console no se permite en producción');
  }
  if (emailProvider === 'resend') {
    if (text('RESEND_API_KEY') === '') {
      errors.push('RESEND_API_KEY es obligatoria con EMAIL_PROVIDER=resend');
    }
    if (text('EMAIL_FROM') === '') {
      errors.push('EMAIL_FROM es obligatoria con EMAIL_PROVIDER=resend');
    }
  }

  const pushProvider = text('PUSH_PROVIDER', 'console');
  if (!['console', 'expo'].includes(pushProvider)) {
    errors.push('PUSH_PROVIDER debe ser console o expo');
  }
  if (pushProvider === 'console' && nodeEnv === 'production') {
    errors.push('PUSH_PROVIDER=console no se permite en producción');
  }

  const webAppUrl = text('WEB_APP_URL', 'http://localhost:3001');
  if (!/^https?:\/\/.+/.test(webAppUrl)) {
    errors.push('WEB_APP_URL debe empezar por http:// o https://');
  }

  if (errors.length > 0) {
    throw new Error(`Configuración inválida:\n- ${errors.join('\n- ')}`);
  }

  return {
    ...config,
    NODE_ENV: nodeEnv,
    PORT: port,
    DATABASE_URL: databaseUrl,
    JWT_ACCESS_SECRET: jwtSecret,
    JWT_ACCESS_TTL_SECONDS: accessTtl,
    REFRESH_TOKEN_TTL_DAYS: refreshDays,
    EMAIL_PROVIDER: emailProvider,
    EMAIL_FROM: text('EMAIL_FROM', 'Agenda de turnos <no-reply@example.com>'),
    PUSH_PROVIDER: pushProvider,
    WEB_APP_URL: webAppUrl.replace(/\/+$/, ''),
    APP_NAME: text('APP_NAME', 'Agenda de turnos'),
    LEGAL_TERMS_VERSION: text('LEGAL_TERMS_VERSION', 'borrador-1'),
    LEGAL_PRIVACY_VERSION: text('LEGAL_PRIVACY_VERSION', 'borrador-1'),
    LEGAL_STORE_IP: truthy(config.LEGAL_STORE_IP, false),
    AUTH_REQUIRE_VERIFIED_EMAIL: truthy(
      config.AUTH_REQUIRE_VERIFIED_EMAIL,
      true,
    ),
  };
}
