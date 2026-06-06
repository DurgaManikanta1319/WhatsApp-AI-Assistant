import basicAuth from 'express-basic-auth';
import { env } from '../config/env.js';

export const basicAuthMiddleware = (req, res, next) => {
  if (req.path === '/health' || env.DISABLE_BASIC_AUTH) {
    return next();
  }

  return basicAuth({
    users: { [env.BASIC_AUTH_USER]: env.BASIC_AUTH_PASSWORD },
    challenge: true,
    realm: 'Personal WhatsApp AI Assistant'
  })(req, res, next);
};
