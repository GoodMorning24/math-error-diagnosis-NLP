const fs = require('fs');
const path = require('path');
const axios = require('axios');

/**
 * 2026年高考数学知识梳理 批量入库脚本 V9 (单层目录适配版)
 * 
 * 逻辑亮点：
 * 1. 递归扫描指定目录下的所有子目录。
 * 2. 优化 L1/L2 判别逻辑，"题型"开头的 Title 强制识别为 L2。
 * 3. 增强选项提取逻辑，支持换行符和分号分隔。
 * 4. 完善字段提取，处理特殊字符和空值。
 */

const BASE_URL = 'http://localhost:3001';
const BASE_DIR = '/Users/aibokalv/Mycode/zhaokao-exam/test/数学/2026年高考数学知识梳理（全国通用）';
const BATCH_SIZE = 10;

// 物理位置提取辅助函数
function extractByMarkers(text, startMarker, endMarker) {
  const startIdx = text.indexOf(startMarker);
  if (startIdx === -1) return '';
  const contentStart = startIdx + startMarker.length;
  const endIdx = text.indexOf(endMarker, contentStart);
  if (endIdx === -1) return text.substring(contentStart).trim();
  return text.substring(contentStart, endIdx).trim();
}

// 递归获取所有文件
function getAllFiles(dirPath, arrayOfFiles) {
  const files = fs.readdirSync(dirPath);
  arrayOfFiles = arrayOfFiles || [];

  files.forEach(function(file) {
    const fullPath = path.join(dirPath, file);
    if (fs.statSync(fullPath).isDirectory()) {
      arrayOfFiles = getAllFiles(fullPath, arrayOfFiles);
    } else {
      if (file.startsWith('atlas_result_') && file.endsWith('.md')) {
        arrayOfFiles.push(fullPath);
      }
    }
  });

  return arrayOfFiles;
}

async function main() {
  if (!fs.existsSync(BASE_DIR)) return console.error(`目录不存在: ${BASE_DIR}`);

  const resultFiles = getAllFiles(BASE_DIR);

  console.log(`\x1b[94m[系统] 启动 V9 同步引擎，扫描到 ${resultFiles.length} 个结果文件\x1b[0m`);

  for (const resultFile of resultFiles) {
    const resultFileName = path.basename(resultFile);
    const l1Name = resultFileName.replace('atlas_result_', '').replace('.md', '').trim();

    console.log(`\n\x1b[94m==================================================\x1b[0m`);
    console.log(`\x1b[1m\x1b[35m[处理中]\x1b[0m 专题: ${l1Name}`);
    
    const content = fs.readFileSync(resultFile, 'utf-8');

    try {
      const kpRes = await axios.get(`${BASE_URL}/knowledge-points`);
      let allKPs = kpRes.data;
      let l1KP = allKPs.find(k => k.name === l1Name && k.level === 1);
      if (!l1KP) {
        const res = await axios.post(`${BASE_URL}/knowledge-points`, { name: l1Name, level: 1 });
        l1KP = res.data;
        allKPs.push(l1KP);
      }

      const l2Mapping = {}; 
      const summaryParts = content.split(/\[\s*SUMMARY_START\s*\]/gi);
      summaryParts.shift();

      for (const sPart of summaryParts) {
        const sBody = sPart.split(/\[\s*SUMMARY_END\s*\]/i)[0];
        const title = extractByMarkers(sBody, '[TITLE_START]', '[TITLE_END]');
        const concepts = extractByMarkers(sBody, '[CONCEPTS_START]', '[CONCEPTS_END]');
        const tips = extractByMarkers(sBody, '[TIPS_START]', '[TIPS_END]');

        if (title) {
          const isQuestionType = title.includes('题型');
          const isL1Summary = !isQuestionType && (title.includes('专题') || title === l1Name);
          
          if (isL1Summary) {
            await axios.put(`${BASE_URL}/knowledge-points/${l1KP._id}`, {
              coreConcepts: concepts,
              solvingTips: tips
            });
            l2Mapping[l1Name] = l1KP._id;
            l2Mapping[title] = l1KP._id;
          } else {
            let l2KP = allKPs.find(k => k.name === title && k.parentId === l1KP._id);
            if (!l2KP) {
              const res = await axios.post(`${BASE_URL}/knowledge-points`, { 
                name: title, level: 2, parentId: l1KP._id,
                coreConcepts: concepts, solvingTips: tips
              });
              l2KP = res.data;
              allKPs.push(l2KP);
            } else {
              await axios.put(`${BASE_URL}/knowledge-points/${l2KP._id}`, {
                coreConcepts: concepts, solvingTips: tips
              });
            }
            l2Mapping[title] = l2KP._id;
          }
        }
      }

      const questionParts = content.split(/\[\s*QUESTION_START\s*\]/gi);
      questionParts.shift(); 

      const groups = {};
      for (const part of questionParts) {
        if (!part.includes('[QUESTION_END]')) continue;
        const block = part.split(/\[\s*QUESTION_END\s*\]/i)[0].trim();
        
        const extractField = (key) => {
          const tag = `【${key}】`;
          const idx = block.indexOf(tag);
          if (idx === -1) return '';
          let s = idx + tag.length;
          while (s < block.length && /[:：\s]/.test(block[s])) s++;
          const nextIdx = block.indexOf('\n【', s);
          return block.substring(s, nextIdx === -1 ? block.length : nextIdx).trim();
        };

        const label = extractField('标签');
        let targetId = l2Mapping[label];
        if (!targetId) {
            const fuzzyKey = Object.keys(l2Mapping).find(k => k.startsWith(label) || label.startsWith(k));
            if (fuzzyKey) targetId = l2Mapping[fuzzyKey];
        }
        if (!targetId) targetId = l1KP._id;

        if (!groups[targetId]) groups[targetId] = [];

        const optionsRaw = extractField('选项');
        let options = [];
        if (optionsRaw && optionsRaw !== '/' && optionsRaw !== '无') {
            const normalized = optionsRaw.replace(/；/g, ';').replace(/\n/g, ';');
            options = normalized.split(';').map(o => o.trim()).filter(o => o);
        }

        groups[targetId].push({
          type: extractField('题型') || 'essay',
          categoryTag: label,
          content: extractField('题干'),
          options: options,
          answer: extractField('答案'),
          thought: extractField('思路'),
          analysis: extractField('过程'),
          methods: extractField('思想方法').split(/[,，、]/).map(m => m.trim()).filter(m => m),
          origin: extractField('来源'),
          difficulty: 3
        });
      }

      let totalQ = 0;
      for (const [kpId, questions] of Object.entries(groups)) {
        if (questions.length === 0) continue;
        for (let i = 0; i < questions.length; i += BATCH_SIZE) {
          try {
            await axios.post(`${BASE_URL}/bank-questions/batch-import`, {
              kpId, questions: questions.slice(i, i + BATCH_SIZE)
            });
            process.stdout.write(`\x1b[32m.\x1b[0m`);
            totalQ += questions.slice(i, i + BATCH_SIZE).length;
          } catch (e) {
            process.stdout.write(`\x1b[31mx\x1b[0m`);
            console.error(`\nBatch failed for KP ${kpId}: ${e.message}`);
          }
        }
      }

      console.log(`\n\x1b[1m\x1b[32m[成功]\x1b[0m "${l1Name}" 同步任务圆满完成，共入库 ${totalQ} 道题`);

    } catch (err) {
      console.error(`\n\x1b[31m[错误] 处理失败:\x1b[0m`, err.message);
    }
  }
}

main().catch(console.error);
