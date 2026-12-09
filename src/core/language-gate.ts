/**
 * Story 0018 (ADR 0002 decision 6): generic supported-language gate. It is defined only from the
 * supported languages, French and English; it lists no word of any other language. It answers one
 * question: does the request's prose carry a supported-language frame? It never identifies languages.
 */

/**
 * Closed-class French and English words (the list measured at Gate 1, Story 0018 Section 4.6).
 * Story 0018 D2: forms that are common in other Latin-script languages are left out, for example
 * `de`, `la`, `en`, `un`, `a`, `e`, `il`, `in`, `do`, `die`, `no`; Gate 2 removes only forms that
 * the multilingual invariant suite shows to collide. `le` and the `l'` elision collide with Italian
 * but are kept: removing them makes short French requests abstain (Story 0018 residual R2).
 */
const ENGLISH_FRAME = [
  "the", "and", "with", "for", "to", "of", "is", "are", "was", "be", "this", "that", "these", "those",
  "from", "into", "onto", "please", "can", "could", "would", "should", "will", "you", "your", "my",
  "our", "we", "it", "its", "all", "any", "each", "every", "not", "on", "by", "at", "an", "as", "or",
  "if", "so", "than", "then", "which", "what", "how", "why", "when", "where", "who", "there", "their",
  "them", "they",
]
const FRENCH_FRAME = [
  "le", "les", "des", "du", "au", "aux", "et", "avec", "pour", "dans", "sur", "sous", "est", "sont",
  "cette", "ce", "ces", "qui", "quoi", "quand", "comment", "pourquoi", "où", "je", "nous", "vous",
  "ils", "elles", "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "notre", "nos", "votre",
  "vos", "leur", "leurs", "pas", "ne", "plus", "peux", "peut", "pouvez", "merci", "stp", "svp",
  "chaque", "tous", "toutes", "tout", "toute",
]
const FRAME_WORDS: ReadonlySet<string> = new Set([...ENGLISH_FRAME, ...FRENCH_FRAME])
/** French elision (`l'`, `d'`, `qu'`, …), as approved in Story 0018 Section 4.2. */
const FRENCH_ELISION = /(?:^|[^\p{L}])(?:l|d|j|qu|n|s|c|m|t)'\p{L}/u
/** The French and English alphabet: `a–z` plus the French diacritic letters. */
const SUPPORTED_LETTER = /[a-zàâæçéèêëîïôœùûüÿ]/u
const LATIN_LETTER = /\p{Script=Latin}/u

/** Story 0018 D3 thresholds. */
const MAX_UNFRAMED_WORDS = 4
const MIN_FRAME_WITH_FOREIGN_LETTER = 2

/**
 * Removes code, URLs, paths, and identifiers, so that code-only requests are never judged by
 * language. Sentence punctuation is not an identifier: only an internal dot is.
 */
function prose(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[‘’]/gu, "'")
    .replace(/```[\s\S]*?(?:```|$)/gu, " ")
    .replace(/`[^`]*`/gu, " ")
    .split(/\s+/u)
    .filter((token) => !/^[a-z][a-z0-9+.-]*:\/\//u.test(token)
      && !/[\\/]/u.test(token)
      && !/[_(){}[\]=<>#@$]/u.test(token)
      && !/[\p{L}\p{N}]\.[\p{L}\p{N}]/u.test(token))
    .join(" ")
}

/** True when the request's prose lacks a supported-language frame (Story 0018 Section 4.2). */
export function lacksSupportedLanguage(text: string): boolean {
  // The camelCase filter needs the original case, so identifiers are detected before lowercasing.
  const kept = text.normalize("NFC").split(/(\s+)/u)
    .map((token) => (/\p{Ll}\p{Lu}/u.test(token) ? " " : token)).join("")
  const body = prose(kept)
  const letters = body.match(/\p{L}/gu) ?? []
  if (letters.length === 0) return false
  const nonLatin = letters.filter((letter) => !LATIN_LETTER.test(letter)).length
  if (nonLatin * 2 > letters.length) return true
  const words = body.match(/\p{L}+/gu) ?? []
  const frames = new Set(words.filter((word) => FRAME_WORDS.has(word))).size + (FRENCH_ELISION.test(body) ? 1 : 0)
  const foreignLetter = letters.some((letter) => LATIN_LETTER.test(letter) && !SUPPORTED_LETTER.test(letter))
  if (foreignLetter && frames < MIN_FRAME_WITH_FOREIGN_LETTER) return true
  return frames === 0 && words.length > MAX_UNFRAMED_WORDS
}
