// Shared by the main page and the privacy and support pages.
// The visitor's own choice wins; otherwise the page follows the device's language.
export const LANGUAGE_KEY = 'tunebridge-language';

export function initialLanguage(languages, stored, preferred = []) {
  if (languages.includes(stored)) return stored;
  for (const tag of preferred) {
    const code = String(tag).slice(0, 2).toLowerCase();
    if (languages.includes(code)) return code;
  }
  return languages[0];
}
