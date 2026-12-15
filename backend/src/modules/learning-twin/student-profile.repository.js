import { supabaseAdmin } from '../../integrations/supabase/client.js';
import { HttpError } from '../../shared/errors/http-error.js';

function unwrap({ data, error }) {
  if (error) throw new HttpError(500, 'DATABASE_ERROR', 'Could not complete the request.');
  return data;
}

export async function findProfile(userId) {
  return unwrap(await supabaseAdmin.from('profiles').select('grade,subjects,locale').eq('id', userId).maybeSingle());
}

export async function updateProfile(userId, input) {
  return unwrap(await supabaseAdmin.from('profiles').update(input).eq('id', userId)
    .select('grade,subjects,locale').single());
}
