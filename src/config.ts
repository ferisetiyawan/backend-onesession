import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  encryptionKey: process.env.ENCRYPTION_KEY || '',
  // PORTAL_URL (base URL frontend) selalu diizinkan; CORS_ORIGINS untuk tambahan.
  corsOrigins: [
    ...(process.env.PORTAL_URL ? [process.env.PORTAL_URL] : []),
    ...(process.env.CORS_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  ],
};
