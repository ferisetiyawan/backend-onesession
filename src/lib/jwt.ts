import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export interface JwtPayload {
  sub: number;
  email: string;
  name: string;
  role: 'ADMIN' | 'MEMBER';
}

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: string;
}

export function signToken(user: SessionUser): string {
  return jwt.sign(
    { email: user.email, name: user.name, role: user.role },
    config.jwtSecret,
    { subject: String(user.id), expiresIn: config.jwtExpiresIn as any }
  );
}

export function verifyToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, config.jwtSecret);
  if (typeof decoded === 'string') {
    throw new Error('Token payload bukan object');
  }
  return decoded as unknown as JwtPayload;
}
