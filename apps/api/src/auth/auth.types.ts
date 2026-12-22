export interface AuthUser {
  id: string;
  isSuperAdmin: boolean;
}

// Contenido del token de acceso: sub = id del usuario, sa = super admin.
export interface AccessTokenPayload {
  sub: string;
  sa: boolean;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number; // segundos de vida del token de acceso
}

// Forma mínima de la petición HTTP (sirve con Express y con Fastify).
export interface HttpRequestLike {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
  user?: AuthUser;
}
