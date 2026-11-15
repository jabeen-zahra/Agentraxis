import jwt from 'jsonwebtoken';
import { env } from './env';

export interface AuthTokenPayload {
  sub: string;
  email: string;
}

const COOKIE_NAME = 'agentraxis_session';
const EXPIRES_IN_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: EXPIRES_IN_SECONDS });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
}

export const AUTH_COOKIE_NAME = COOKIE_NAME;
export const AUTH_COOKIE_MAX_AGE_MS = EXPIRES_IN_SECONDS * 1000;
