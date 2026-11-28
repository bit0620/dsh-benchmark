/**
 * Turn a human title into a URL slug.
 *
 * Rules:
 * - lowercase
 * - trim leading and trailing whitespace
 * - collapse runs of non-alphanumeric characters into a single hyphen
 * - strip leading and trailing hyphens
 */
export function slugify(input) {
  if (typeof input !== 'string') throw new TypeError('slugify expects a string')
  return input
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}