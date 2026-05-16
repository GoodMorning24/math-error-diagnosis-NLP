/**
 * Question Parser Utility
 *
 * Helper functions to extract options and other data from question content.
 */

/**
 * Parse options from question content.
 * Attempts to extract option strings from content that contains options embedded.
 *
 * Expected formats:
 * - A. option 1
 *   B. option 2
 * - A、选项一
 *   B、选项二
 * - (A) option 1
 *   (B) option 2
 *
 * @param content - The question content text
 * @returns Array of option strings, or empty array if not found
 */
export function parseOptionsFromContent(content: string): string[] {
  if (!content) return [];

  const options: string[] = [];

  // Pattern 1: Match lines with "A.", "B.", "C.", "D." etc.
  const pattern1 = /(?:^|\n)\s*([A-H])[.、]\s*([^\n]+)/g;
  let match: RegExpExecArray | null = pattern1.exec(content);

  while (match) {
    options.push((match[2] ?? '').trim());
    match = pattern1.exec(content);
  }

  // Pattern 2: Match lines with "(A)", "(B)", "(C)", "(D)" etc.
  if (options.length === 0) {
    const pattern2 = /(?:^|\n)\s*\(([A-H])\)\s*([^\n]+)/g;
    match = pattern2.exec(content);

    while (match) {
      options.push((match[2] ?? '').trim());
      match = pattern2.exec(content);
    }
  }

  // Pattern 3: Match LaTeX-style options like \item A, \item B
  if (options.length === 0) {
    const pattern3 = /\\item\s+([A-H])[.、]?\s*([^\n\\]+)/g;
    match = pattern3.exec(content);

    while (match) {
      options.push((match[2] ?? '').trim());
      match = pattern3.exec(content);
    }
  }

  return options;
}

/**
 * Get question options with fallback parsing.
 * Returns the options array if available, otherwise attempts to parse from content.
 *
 * @param question - The question object
 * @returns Array of option strings
 */
export function getQuestionOptions(question: any): string[] {
  // Use options field if available and non-empty
  if (question.options && Array.isArray(question.options) && question.options.length > 0) {
    return question.options;
  }

  // For choice questions, try to parse from content
  if (question.type === 'choice' || question.type === 'multiple_choice') {
    const parsed = parseOptionsFromContent(question.content || '');
    if (parsed.length > 0) {
      return parsed;
    }
  }

  return [];
}
