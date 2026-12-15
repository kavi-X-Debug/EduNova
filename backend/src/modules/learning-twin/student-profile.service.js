import { HttpError } from '../../shared/errors/http-error.js';
import * as repo from './student-profile.repository.js';

const SUBJECTS = new Set(['maths', 'science', 'sinhala', 'english', 'ict']);

function toProfile(row) {
  return row?.grade ? { grade: row.grade, subjects: row.subjects ?? [], locale: row.locale ?? 'en' } : null;
}

export async function getStudentProfile(userId) {
  return toProfile(await repo.findProfile(userId));
}

export async function saveStudentProfile(userId, input) {
  if (!input.subjects.every((subject) => SUBJECTS.has(subject))) {
    throw new HttpError(400, 'INVALID_SUBJECT', 'Select subjects from the Grade 6 curriculum.');
  }
  return toProfile(await repo.updateProfile(userId, input));
}
