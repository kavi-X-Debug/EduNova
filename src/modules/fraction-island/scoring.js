export function fractionMatches(answer, expected) {
  return answer.denominator > 0 && answer.numerator * expected.denominator === expected.numerator * answer.denominator;
}
export function recommend(correct, phase) {
  if (!correct) return { action: 'show_guided_example', reason: 'incorrect_attempt' };
  if (phase === 'diagnostic') return { action: 'advance', reason: 'diagnostic_correct' };
  return { action: 'schedule_recall', reason: 'correct_answer' };
}
