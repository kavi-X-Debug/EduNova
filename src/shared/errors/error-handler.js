import { HttpError } from './http-error.js';
export function errorHandler(error, _req, res, _next) {
  const validation = error?.name === 'ZodError';
  const status = error instanceof HttpError ? error.status : validation ? 400 : Number.isInteger(error?.status) && error.status < 500 ? error.status : 500;
  const code = error instanceof HttpError ? error.code : validation ? 'VALIDATION_ERROR' : status === 404 ? 'NOT_FOUND' : 'INTERNAL_ERROR';
  const message = status >= 500 ? 'An unexpected error occurred.' : validation ? 'Request validation failed.' : error.message;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: { code, message } });
}
