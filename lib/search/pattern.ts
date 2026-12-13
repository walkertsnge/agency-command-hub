/**
 * ILIKE pattern for palette search. Keeps letters, digits and a few name characters, which
 * drops LIKE wildcards and the characters that carry meaning in a PostgREST `or()` filter
 * string (commas, brackets, quotes).
 */
export function likePattern(q: string) {
  const safe = q.replace(/[^\p{L}\p{N} .\-@&'/]/gu, " ").replace(/\s+/g, " ").trim();
  return `%${safe}%`;
}
