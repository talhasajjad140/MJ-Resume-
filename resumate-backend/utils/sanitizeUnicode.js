/**
 * Strips unpaired UTF-16 surrogates from a string.
 *
 * JavaScript's .slice() cuts on code units, so truncating a string can split
 * an emoji and leave a lone surrogate. JSON.stringify emits it verbatim, and
 * strict JSON parsers — including the Anthropic API's — reject the body with
 * "no low surrogate in string". Job descriptions scraped from postings are
 * full of emojis, which made resume generation fail on affected jobs.
 */
function sanitizeUnicode(value) {
  return String(value ?? '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '')
    .replace(/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
}

module.exports = { sanitizeUnicode };
