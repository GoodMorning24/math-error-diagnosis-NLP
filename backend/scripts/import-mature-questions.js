const fs = require('fs');
const path = require('path');
const axios = require('axios');
const crypto = require('crypto');

/**
 * 成熟题库样例数据导入脚本
 * 
 * 功能：
 * 1. 合并题干 JSON 和 解析 JSON。
 * 2. 自动转换字段映射（对齐专业题库标准）。
 * 3. 批量导入到系统原子题库。
 */

const BASE_URL = 'http://localhost:3001';
const STEM_FILE = path.join(__dirname, '高中数学试题接口题干样例(LATEX).json');
const ANALYSIS_FILE = path.join(__dirname, '高中数学试题接口解析样例(LATEX).json');

// 难度映射逻辑：成熟系统 Degree (0-1, 1为最易) -> 系统难度 (1-5, 5为最难)
function mapDifficulty(degree) {
  if (!degree) return 3;
  const d = parseFloat(degree);
  // 0.8 -> 2星, 0.6 -> 3星, 0.4 -> 4星
  return Math.max(1, Math.min(5, Math.round((1 - d) * 5 + 1)));
}

// 题型映射
function mapType(cate) {
  const map = {
    1: 'choice',
    2: 'fill',
    3: 'multiple_choice',
    9: 'essay'
  };
  return map[cate] || 'essay';
}

// HTML 简单清洗（成熟系统常带 <br /> 等标签）
function cleanHtml(html) {
  if (!html) return '';
  return html.replace(/<br\s*\/?>/gi, '\n')
             .replace(/&nbsp;/g, ' ')
             .replace(/<\/?[^>]+(>|$)/g, "");
}

async function main() {
  if (!fs.existsSync(STEM_FILE) || !fs.existsSync(ANALYSIS_FILE)) {
    return console.error('错误：找不到样例 JSON 文件，请确保文件位于 scripts 目录下');
  }

  console.log(`\x1b[94m[系统] 开始合并并导入成熟题库数据...\x1b[0m`);

  const stemData = JSON.parse(fs.readFileSync(STEM_FILE, 'utf-8'));
  const analysisData = JSON.parse(fs.readFileSync(ANALYSIS_FILE, 'utf-8'));

  // 以 SID 为索引合并数据
  const mergedMap = new Map();

  // 先处理解析数据（因为内容最全）
  analysisData.forEach(item => {
    mergedMap.set(item.SID, item);
  });

  // 再用题干数据补充（如果有 SID 没在解析里的话）
  stemData.forEach(item => {
    if (!mergedMap.has(item.SID)) {
      mergedMap.set(item.SID, item);
    }
  });

  const finalQuestions = Array.from(mergedMap.values()).map(raw => {
    // 转换到本系统的数据结构
    return {
      content: cleanHtml(raw.Content),
      type: mapType(raw.Cate),
      options: (raw.Options || []).map(opt => cleanHtml(opt)),
      answer: raw.DisplayAnswer,
      thought: cleanHtml(raw.Analyse), // 对应思路分析
      analysis: cleanHtml(raw.Method), // 对应解题过程
      methods: (raw.Topics || []).map(t => t.Value), // 对应思想方法
      origin: raw.Label ? cleanHtml(raw.Label).replace(/[（）()]/g, '') : '外部导入',
      difficulty: mapDifficulty(raw.Degree),
      md5: crypto.createHash('md5').update(raw.Content).digest('hex')
    };
  });

  console.log(`\x1b[90m[数据] 合并完成，共 ${finalQuestions.length} 道题目准备导入\x1b[0m`);

  // 提交到后端
  let successCount = 0;
  for (const q of finalQuestions) {
    try {
      // 使用 batch-import 接口或普通单题接口
      // 这里为了简单，直接调用单题创建接口
      await axios.post(`${BASE_URL}/bank-questions`, q);
      successCount++;
      process.stdout.write(`\x1b[32m.\x1b[0m`);
    } catch (err) {
      if (err.response?.status === 409 || err.message.includes('duplicate')) {
        // console.log(`\n\x1b[33m[跳过] 题目已存在: ${q.content.substring(0, 20)}...\x1b[0m`);
      } else {
        console.error(`\n\x1b[31m[错误] 导入失败: ${err.message}\x1b[0m`);
      }
    }
  }

  console.log(`\n\n\x1b[1m\x1b[32m[成功]\x1b[0m 已成功导入 ${successCount} 道专业题目到原子题库！`);
}

main().catch(console.error);
