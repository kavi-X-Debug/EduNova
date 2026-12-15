import { curriculum } from '../learning-path/learning-path.service.js';
import * as repo from './learning-twin.repository.js';

function readinessBand(level) {
  if (level >= 0.85) return 'strong';
  if (level >= 0.65) return 'secure';
  if (level >= 0.4) return 'developing';
  return 'building';
}

export async function getMastery(studentId) {
  const { attempts, completions } = await repo.getEvidence(studentId);
  const evidence = new Map();
  for (const attempt of attempts) {
    const conceptId = attempt.fraction_questions?.concept_id;
    if (!conceptId) continue;
    const item = evidence.get(conceptId) ?? { correct: 0, attempts: 0, completed: 0, updatedAt: null };
    item.attempts += 1;
    if (attempt.correctness) item.correct += 1;
    if (!item.updatedAt || attempt.answered_at > item.updatedAt) item.updatedAt = attempt.answered_at;
    evidence.set(conceptId, item);
  }
  for (const completion of completions) {
    const item = evidence.get(completion.concept_id) ?? { correct: 0, attempts: 0, completed: 0, updatedAt: null };
    item.completed += 1;
    if (!item.updatedAt || completion.completed_at > item.updatedAt) item.updatedAt = completion.completed_at;
    evidence.set(completion.concept_id, item);
  }
  const now = new Date().toISOString();
  return curriculum.map(({ id }) => {
    const item = evidence.get(id);
    const count = item?.attempts ?? 0;
    const accuracy = count ? (item.correct + 1) / (count + 2) : 0;
    const evidenceCoverage = Math.min(1, count / 3);
    const completionCoverage = Math.min(1, (item?.completed ?? 0) / 4);
    const level = Math.round(Math.min(1, accuracy * evidenceCoverage * 0.8 + completionCoverage * 0.2) * 100) / 100;
    return { conceptId: id, level, band: readinessBand(level), updatedAt: item?.updatedAt ?? now };
  });
}
