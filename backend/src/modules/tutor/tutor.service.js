import * as repo from './tutor.repository.js';

const NO_SOURCE = {
  en: {
    text: 'I do not have reviewed study material for this topic in this language yet. Please ask your teacher to help you find the right section in your Grade 6 textbook.',
    title: 'EduNova study support',
  },
  si: {
    text: 'මෙම මාතෘකාව සඳහා මෙම භාෂාවෙන් සමාලෝචනය කළ පාඩම් ද්‍රව්‍ය තවම නැහැ. ඔබේ 6 ශ්‍රේණියේ පෙළපොතේ සුදුසු කොටස සොයා ගැනීමට ගුරුවරයාගෙන් උදව් ඉල්ලන්න.',
    title: 'EduNova අධ්‍යයන සහාය',
  },
  ta: {
    text: 'இந்தத் தலைப்பிற்கான இந்த மொழியில் மதிப்பாய்வு செய்யப்பட்ட கற்றல் உள்ளடக்கம் இன்னும் இல்லை. தரம் 6 பாடப்புத்தகத்தில் சரியான பகுதியைக் கண்டறிய உங்கள் ஆசிரியரிடம் உதவி கேளுங்கள்.',
    title: 'EduNova கற்றல் உதவி',
  },
};

export async function askTutor(studentId, { text, locale, conceptId }) {
  const resource = await repo.findReviewedResource(locale, conceptId, text);
  const id = await repo.saveInteraction({
    studentId,
    locale,
    conceptId: conceptId ?? resource?.concept_id,
    resourceId: resource?.id,
    hasReviewedResource: Boolean(resource),
  });
  if (!resource) {
    const fallback = NO_SOURCE[locale];
    return {
      id,
      from: 'tutor',
      text: fallback.text,
      sources: [{ title: fallback.title, ref: 'edunova:reviewed-content-support' }],
      locale,
    };
  }
  // The first safe tutor implementation serves only reviewed curriculum content.
  // It does not invent a personalized answer when no reviewed source is available.
  return {
    id,
    from: 'tutor',
    text: resource.body,
    sources: [{ title: resource.title, ref: `resource:${resource.id}` }],
    locale,
  };
}
