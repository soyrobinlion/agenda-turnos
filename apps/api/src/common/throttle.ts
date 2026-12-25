// Límite de peticiones por minuto y por IP para una ruta.
export const perMinute = (limit: number) => ({
  default: { limit, ttl: 60_000 },
});
