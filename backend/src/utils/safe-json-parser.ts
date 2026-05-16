/**
 * 安全解析 JSON 字符串，处理各种大模型返回的格式
 * 支持：
 * 1. 标准 JSON
 * 2. 包含 ```json ... ``` 的 markdown 格式
 * 3. 包含 ``` ... ``` 的 markdown 格式
 * 4. JSON 前后有额外文本的情况
 */

/**
 * 从文本中提取 JSON 内容
 * @param text 可能包含 JSON 的文本
 * @returns 解析后的对象，如果失败返回 null
 */
export function safeJsonParse<T = any>(text: string): T | null {
  if (!text || typeof text !== 'string') {
    return null;
  }

  let jsonText = text.trim();

  // 1. 尝试直接解析
  try {
    return JSON.parse(jsonText);
  } catch (e) {
    // 继续尝试其他方式
  }

  // 2. 移除 markdown 代码块标记 ```json 和 ```
  jsonText = jsonText.replace(/^```json\s*/i, '');
  jsonText = jsonText.replace(/^```\s*/i, '');
  jsonText = jsonText.replace(/\s*```$/, '');
  jsonText = jsonText.trim();

  try {
    return JSON.parse(jsonText);
  } catch (e) {
    // 继续尝试
  }

  // 3. 使用正则表达式提取第一个完整的 JSON 对象
  // 查找以 { 开始，以 } 结束的内容
  const objectMatch = jsonText.match(/\{[\s\S]*\}/);
  if (objectMatch) {
    try {
      return JSON.parse(objectMatch[0]);
    } catch (e) {
      // 继续尝试
    }
  }

  // 4. 查找以 [ 开始，以 ] 结束的内容
  const arrayMatch = jsonText.match(/\[[\s\S]*\]/);
  if (arrayMatch) {
    try {
      return JSON.parse(arrayMatch[0]);
    } catch (e) {
      // 继续尝试
    }
  }

  // 5. 尝试提取最外层的 { ... } 或 [ ... ]（支持嵌套）
  let braceCount = 0;
  let startIndex = -1;
  let endIndex = -1;

  for (let i = 0; i < jsonText.length; i++) {
    const char = jsonText[i];

    if (char === '{' || char === '[') {
      if (startIndex === -1) {
        startIndex = i;
      }
      braceCount++;
    } else if (char === '}' || char === ']') {
      braceCount--;
      if (braceCount === 0 && startIndex !== -1) {
        endIndex = i + 1;
        break;
      }
    }
  }

  if (startIndex !== -1 && endIndex !== -1) {
    try {
      return JSON.parse(jsonText.substring(startIndex, endIndex));
    } catch (e) {
      // 最后一次尝试失败
    }
  }

  // 6. 尝试修复常见的 JSON 格式问题
  // 移除控制字符（除了换行、制表符等）
  let cleanedText = jsonText.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');
  // 移除多余的逗号（如 {a:1,} -> {a:1}）
  cleanedText = cleanedText.replace(/,\s*([}\]])/g, '$1');

  try {
    return JSON.parse(cleanedText);
  } catch (e) {
    // 最后尝试失败
  }

  // 所有尝试都失败，返回 null
  return null;
}

/**
 * 尝试解析 JSON，如果失败返回默认值
 * @param text 可能包含 JSON 的文本
 * @param defaultValue 解析失败时返回的默认值
 * @returns 解析后的对象或默认值
 */
export function jsonParseOrDefault<T>(text: string, defaultValue: T): T {
  const result = safeJsonParse<T>(text);
  return result !== null ? result : defaultValue;
}
