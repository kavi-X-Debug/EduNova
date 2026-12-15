import { supabaseAuth } from '../integrations/supabase/client.js';
import { HttpError } from '../shared/errors/http-error.js';

export async function requireUser(req, _res, next) {
  try {
    const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) throw new HttpError(401, 'UNAUTHORIZED', 'A valid bearer token is required.');
    const { data, error } = await supabaseAuth.auth.getUser(token);
    if (error || !data.user) throw new HttpError(401, 'UNAUTHORIZED', 'The access token is invalid or expired.');
    req.user = data.user;
    next();
  } catch (error) { next(error); }
}
