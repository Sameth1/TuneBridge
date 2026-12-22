// Privacy and support pages hold both languages; the reader's own comes first.
import { LANGUAGE_KEY, initialLanguage } from './language.js';

let stored = null;
try { stored = localStorage.getItem(LANGUAGE_KEY); } catch { /* storage refused */ }
const language = initialLanguage(['en', 'tr'], stored, navigator.languages);
const section = document.querySelector(`main section[lang="${language}"]`);
if (section) section.parentElement.prepend(section);
document.documentElement.lang = language;
