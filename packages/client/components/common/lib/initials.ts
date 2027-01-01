/**
 * Initials as the app draws them for anything without a picture (a server,
 * a group, a team): the letter each word is known by, at most two.
 */
export const ARABIC_LETTER = /[\u0620-\u064A\u066E-\u06D3\u06FA-\u06FF]/u;
const MARKS =
  /[\u0300-\u036F\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u202A-\u202E\u2060-\u2069]/gu;

/**
 * The letter a word is known by: its first letter, as one whole character
 * (an emoji or a letter outside the basic plane is not cut in half). An
 * Arabic word is known by the letter after its definite article: «الأصدقاء»
 * gives «أ», not the article's alef. Vowel marks and tatweel are dropped.
 */
function firstLetter(word: string) {
  const letters = Array.from(word.replace(MARKS, ""));
  if (
    letters.length > 3 &&
    letters[0] === "ا" &&
    letters[1] === "ل" &&
    ARABIC_LETTER.test(letters[2])
  )
    return letters[2];
  return letters[0];
}

/**
 * Generate initials from some string
 * @param input Input string
 * @param maxLength Max number of initials
 * @returns Initials from string, all of one script: «سيرفر adam» gives «س»
 */
export function toInitials(input: string, maxLength = 2) {
  const letters = input
    .split(/\s+/)
    .map(firstLetter)
    .filter((x) => x)
    .slice(0, maxLength);
  // Arabic beside Latin reads as neither, and runs both ways
  const arabic = ARABIC_LETTER.test(letters[0] ?? "");
  return letters.filter((x) => ARABIC_LETTER.test(x) === arabic);
}

/**
 * The initials as drawn. Arabic letters would join into a word («مكتبة
 * الأصدقاء» read «ما», "what"), so a zero-width non-joiner keeps each one
 * standing alone: «م أ», unjoined.
 */
export function initialsText(input: string, maxLength = 2) {
  const letters = toInitials(input, maxLength);
  return letters.join(
    letters.some((x) => ARABIC_LETTER.test(x)) ? "\u200C" : "",
  );
}
