import { supabaseAdmin } from '../../integrations/supabase/client.js';
import { HttpError } from '../../shared/errors/http-error.js';

function unwrap({ data, error }) {
  if (error) throw new HttpError(500, 'DATABASE_ERROR', 'Could not complete the request.');
  return data;
}

export async function findReviewedResource(locale, conceptId, questionText) {
  let query = supabaseAdmin.from('learning_resources')
    .select('id,title,body,concept_id').eq('locale', locale).eq('status', 'approved')
    .eq('is_active', true).order('created_at', { ascending: false }).limit(200);
  if (conceptId) query = query.eq('concept_id', conceptId);
  const rows = unwrap(await query);
  if (conceptId) return rows[0] ?? null;

  const stopWords = new Set(['the','and','for','how','what','why','when','where','does','do','can','could','would','please','help','explain','teach','tell','about','with','this','that','are','is','was','were','you','me','my','i']);
  const terms = [...new Set((questionText.match(/[\p{L}\p{N}]+/gu) ?? [])
    .map((term) => term.toLocaleLowerCase(locale))
    .filter((term) => [...term].length >= 3 && !stopWords.has(term)))];
  if (!terms.length) return null;
  const ranked = rows.map((row) => {
    const title = row.title.toLocaleLowerCase(locale);
    const body = row.body.toLocaleLowerCase(locale);
    const concept = row.concept_id.toLocaleLowerCase(locale).replaceAll('-', ' ');
    const score = terms.reduce((total, term) => total + (title.includes(term) || concept.includes(term) ? 3 : body.includes(term) ? 1 : 0), 0);
    return { row, score };
  }).sort((a, b) => b.score - a.score);
  return ranked[0]?.score > 0 ? ranked[0].row : null;
}

export async function saveInteraction({ studentId, locale, conceptId, resourceId, hasReviewedResource }) {
  const interaction = unwrap(await supabaseAdmin.from('tutor_interactions').insert({
    student_id: studentId,
    locale,
    concept_id: conceptId ?? null,
    source_resource_id: resourceId ?? null,
    answered_from_reviewed_resource: hasReviewedResource,
  }).select('id').single());
  unwrap(await supabaseAdmin.from('reward_events').insert({
    student_id: studentId,
    event_type: 'tutor_asked',
    event_key: interaction.id,
    payload: { locale, conceptId: conceptId ?? null },
  }));
  return interaction.id;
}
