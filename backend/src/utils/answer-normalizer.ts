/**
 * Answer Normalization Utility for Backend
 *
 * Handles normalization of answer strings to account for various AI response formats.
 * Used for history statistics aggregation and answer comparison.
 */

/**
 * Normalize an answer string by extracting the core answer part.
 * Handles various formats returned by AI:
 * - "A" → "A"
 * - "A. 3√2" → "A"
 * - "选项A" → "A"
 * - "选A" → "A"
 * - "答案: A" → "A"
 * - "A,B,C" → "ABC" (for multiple choice)
 *
 * @param answer - The raw answer string
 * @returns The normalized core answer
 */
export function normalizeAnswer(answer: string): string {
  if (!answer) return '';

  // Remove leading/trailing whitespace
  let normalized = answer.trim();

  // Remove common prefixes first
  normalized = normalized
    .replace(/^(答案|选|选项)?[：:、]\s*/i, '')
    .replace(/^\([单多]\s*选[题]?\)[：:、]?\s*/i, '');

  // Check if this looks like a multiple choice answer (contains multiple option letters)
  const hasMultipleOptions = /^[A-H][,，、\s]+[A-H]/.test(normalized);

  if (hasMultipleOptions) {
    // Extract all option letters A-H, remove all separators and spaces
    const letters = normalized.match(/[A-H]/gi);
    if (letters) {
      // Sort and deduplicate letters
      const uniqueLetters = [
        ...new Set(letters.map((l) => l.toUpperCase())),
      ].sort();
      return uniqueLetters.join('');
    }
  }

  // Single choice: Match option letter patterns (A, B, C, D, E, F, G, H)
  // Patterns: "A", "A.xxx", "选项A", "选A", etc.
  const optionMatch = normalized.match(
    /^([A-H])[.、\s]|选项([A-H])|选([A-H])/i,
  );
  if (optionMatch) {
    const match = optionMatch[1] || optionMatch[2] || optionMatch[3];
    return match ? match.toUpperCase() : '';
  }

  // Extract option letter followed by space/dot/parenthesis (e.g., "A. 3√2" → "A")
  const bracketMatch = normalized.match(/^([A-H])[\s.、（\(]/);
  if (bracketMatch) {
    return bracketMatch[1] ? bracketMatch[1].toUpperCase() : '';
  }

  return normalized;
}

/**
 * Compare two answers to check if they are equivalent.
 *
 * For multiple choice, "A,B,C", "ABC", "A、B、C" are all treated as "ABC"
 *
 * @param answer1 - First answer string
 * @param answer2 - Second answer string
 * @returns true if the answers are equivalent after normalization
 */
export function areAnswersEquivalent(
  answer1: string,
  answer2: string,
): boolean {
  const norm1 = normalizeAnswer(answer1).toUpperCase();
  const norm2 = normalizeAnswer(answer2).toUpperCase();

  // For choice answers (single or multiple), after normalization:
  // Single choice: "A" vs "A"
  // Multiple choice: "ABC" vs "ABC" (all separators removed)

  // Check if both are option-only answers (only contain letters A-H)
  const isOnlyOptions1 = /^[A-H]+$/.test(norm1);
  const isOnlyOptions2 = /^[A-H]+$/.test(norm2);

  if (isOnlyOptions1 && isOnlyOptions2) {
    // Both are choice answers, compare as sets (order doesn't matter for multiple choice)
    if (norm1 === norm2) return true;

    // For multiple choice, check if they have the same options
    const set1 = new Set(norm1.split(''));
    const set2 = new Set(norm2.split(''));

    if (set1.size === set2.size) {
      for (const item of set1) {
        if (!set2.has(item)) return false;
      }
      return true;
    }
    return false;
  }

  // For non-choice answers (fill-in, essay), use string comparison
  if (norm1 === norm2) return true;

  // Include matching (for tolerance with non-choice answers)
  if (norm1 && norm2 && (norm1.includes(norm2) || norm2.includes(norm1))) {
    return true;
  }

  return false;
}

/**
 * Group answer histories by normalized answer for statistics.
 *
 * @param histories - Array of answer history objects with `answer` property
 * @returns Array of grouped statistics with answer, count, and percentage
 */
export interface AnswerHistoryItem {
  answer: string;
  timestamp?: Date;
  [key: string]: any;
}

export interface AnswerStats {
  answer: string;
  count: number;
  percentage: number;
}

export function groupAnswersByNormalized(
  histories: AnswerHistoryItem[],
): AnswerStats[] {
  const grouped = new Map<string, AnswerHistoryItem[]>();

  // Group by normalized answer
  for (const h of histories) {
    const key = normalizeAnswer(h.answer);
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key)!.push(h);
  }

  const total = histories.length;
  const result: AnswerStats[] = [];

  // Convert to stats array, sorted by count descending
  for (const [answer, items] of grouped.entries()) {
    result.push({
      answer,
      count: items.length,
      percentage: total > 0 ? Math.round((items.length / total) * 100) : 0,
    });
  }

  return result.sort((a, b) => b.count - a.count);
}
