import dotenv from 'dotenv'
import 'dotenv/config';

dotenv.config()

export const JWT_CONFIG = {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
    rememberExpiresIn: process.env.JWT_REMEMBER_EXPIRES_IN || '30d'
};



export const jwtConfig = {
  secret: process.env.JWT_SECRET || 'chave-secreta-refe-2026',
  expiresIn: '7d',
};