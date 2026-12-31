# Grade 6 maths lessons: what a teacher should check

Written by an AI and not checked by a native speaker. Terms come first from the glossaries printed in the English-medium textbooks and the Teacher's Guide. Those glossaries use old fonts, so I decoded them by hand.

## Check first: words the textbook glossary did not confirm
| English | Sinhala used | Tamil used | Question |
|---|---|---|---|
| net of a solid | පතරොම | வலையுரு | Is this the textbook word? දැල is kept only as a keyword |
| perimeter | පරිමිතිය | சுற்றளவு | Confirm |
| quadrilateral | චතුරස්‍රය | நாற்பக்கல் | Confirm |
| square number | සමචතුරස්‍ර සංඛ්‍යා | சதுர எண்கள் | Confirm |
| equivalent fraction / ratio | තුල්‍ය (fraction is in the Guide) | சமவலு | Confirm the Tamil |
| squared / cubed | වර්ගය / ඝනය | வர்க்கம் / கனம் | Confirm |
| 2 to the power 3 | 2 හි 3 වන බලය | 2 இன் 3 ஆம் வலு | Is this how it is read in class? |
| n plus 4, x minus 6 | n එකතු කිරීම 4, x අඩු කිරීම 6 | n சக 4, x சய 6 | Is this how it is read in class? |
| unknown constant | අඥාත නියතය | தெரியாத ஒருமை உறுப்பு | Confirm |
| minus 3 | සෘණ 3 | மறை 3 | Confirm the spoken form |
| compass, map | මාලිමාව, සිතියම | திசையறி கருவி, வரைபடம் | Confirm the Tamil |
| cordial | කෝඩියල් | பழப்பாகு | Is கோடியல் more natural? |
| bundle of five tally marks | මිටිය | கட்டு | Confirm |

## Different from the app's current wording
The lessons follow the textbook glossary; `src/i18n` differs. Please choose one.
- Rounding: lessons වටැයීම / மட்டந்தட்டல்; app වටයීම / முழுமையாக்கல். Both are keywords.
- Estimation: lessons නිමානය; app title ආසන්න අගය.
- Numerator and denominator in Tamil: lessons தொகுதி எண் / பகுதி எண்; app தொகுதி / பகுதி.

## Sentences to read aloud
- `m6-fractions`, all parts: fraction words such as හතරෙන් තුන and நான்கில் மூன்று.
- `m6-decimals`, all parts: digits after the point are read one by one (3 දශම 4 7, 3 தசம் 4 7).
- `m6-number-types-patterns`, part 2: the odd and even rules.
- `m6-ratio`, parts 1 to 4: "1 ට 4" and "1 இற்கு 4".
- `m6-indices`, parts 1 and 3, and the example: repeated multiplication in words.
- `m6-algebraic-expressions`, parts 1 to 3: Latin letters inside Sinhala and Tamil sentences. Test the voice too.
- `m6-directions`, part 1: දකුණ means both "south" and "right".
- `m6-rectilinear-figures`, parts 3 and 4: "the gap stays the same" is used in place of "parallel", as in the textbook.
- Tamil rows and columns are வரிசை and நிரல். Would நிரை be better for "row"?
- Sinhala uses friendly spoken endings (කරනවා, තියෙනවා). Is that right for this age, or should it be the written form?

## Curriculum points I was unsure of
- Dates: the Teacher's Guide and `path.json` use 2026.02.04; the textbook uses dashes (2015-04-08). The lesson teaches dots.
- Midnight: the textbook also allows 24:00 for the end of a day. The lesson teaches only 00:00.
- Trapezium: the textbook asks for one pair of opposite sides with a constant gap. The lesson does not say if a parallelogram also counts.
- Rhombus is in the textbook but not in the outcomes, so it is left out.
- "Unknown constant" and "variable" are kept apart as in the textbook, and only + and - expressions are used.
- Prices, the kiribath recipe, freezer temperatures and people are made-up examples.
