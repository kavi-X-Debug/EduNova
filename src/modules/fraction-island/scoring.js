export function fractionMatches(answer, expected) {
  return answer.denominator > 0 && answer.numerator * expected.denominator === expected.numerator * answer.denominator;
}
export function recommend(correct, phase, supportAction) {
  if (!correct && supportAction === 'visual') return { action: 'show_visual', reason: 'student_requested_visual_support' };
  if (!correct && supportAction === 'equal_parts') return { action: 'review_equal_parts', reason: 'student_requested_equal_parts_support' };
  if (!correct) return { action: 'guided_practice', reason: 'incorrect_attempt' };
  if (phase === 'diagnostic' || phase === 'recall') return { action: 'fresh_retry', reason: phase === 'diagnostic' ? 'diagnostic_correct' : 'recall_correct' };
  return { action: 'scheduled_recall', reason: 'correct_answer' };
}
