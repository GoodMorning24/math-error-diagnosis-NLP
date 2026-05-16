/**
 * Parses the Intelligent Agent output format into structured fields.
 * Expected format includes sections like 【分析】, 【详解】, 【点睛】, 【答案】.
 */
export const parseAgentOutput = (text: string) => {
  const result = {
    answer: '',
    reasoning: '',
    latex: '',
  };

  if (!text) return result;

  // Regex for sections
  // We use specific lookahead to avoid stopping at internal brackets like 【1】
  const sectionLookahead = '(?=【(?:分析|详解|点睛|答案)|$)';
  
  const answerRegex = /【答案】([\s\S]*?)$/;
  const analysisRegex = new RegExp(`【分析】([\\s\\S]*?)${sectionLookahead}`);
  const detailRegex = new RegExp(`【详解】([\\s\\S]*?)${sectionLookahead}`);
  const highlightRegex = new RegExp(`【点睛】([\\s\\S]*?)${sectionLookahead}`);

  // Extract Answer
  const answerMatch = text.match(answerRegex);
  if (answerMatch) {
    result.answer = answerMatch[1].trim();
  } else {
    // Fallback: if no explicit answer section, maybe the whole text is reasoning?
    // Or try to find the last line?
    // For now, leave empty if not found, or maybe user edits it.
  }

  // Extract Reasoning (Analysis + Detail + Highlight)
  let reasoningParts = [];
  
  const analysisMatch = text.match(analysisRegex);
  if (analysisMatch) {
    reasoningParts.push(`**【分析】**\n${analysisMatch[1].trim()}`);
  }

  const detailMatch = text.match(detailRegex);
  if (detailMatch) {
    reasoningParts.push(`**【详解】**\n${detailMatch[1].trim()}`);
  }

  const highlightMatch = text.match(highlightRegex);
  if (highlightMatch) {
    reasoningParts.push(`**【点睛】**\n${highlightMatch[1].trim()}`);
  }

  if (reasoningParts.length > 0) {
    result.reasoning = reasoningParts.join('\n\n');
  } else {
    // If no sections detected, treat whole text as reasoning (except answer if found)
    if (result.answer) {
        // Text before answer
        const idx = text.indexOf('【答案】');
        if (idx > 0) {
            result.reasoning = text.substring(0, idx).trim();
        }
    } else {
        result.reasoning = text;
    }
  }

  // Try to extract LaTeX from answer if it looks like math
  // Simple heuristic: if answer contains typical math symbols or numbers
  if (result.answer) {
      // Just copy answer to latex field for now, assuming standard answer might contain latex
      result.latex = result.answer;
  }

  return result;
};
