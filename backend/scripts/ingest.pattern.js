const fs = require('fs');
const path = require('path');
const axios = require('axios');

/**
 * 2026年高考数学知识梳理 批量入库脚本 V3 (题型架构升级版)
 * 
 * 核心升级：
 * 1. 引入 "QuestionPattern" (题型) 实体。
 * 2. 递归扫描指定目录下的所有子目录。
 * 3. 题目会自动关联到 QuestionPattern (patternId) 和 KnowledgePoint (kpId)。
 * 4. 智能解析 TIPS 为结构化 Steps 和 Pitfalls。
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

// 智能解析 TIPS 为结构化步骤
function parseTipsToStrategy(tipsText) {
  if (!tipsText) return [];
  
  // 1. 先尝试提取并移除易错点（假设易错点在最后）
  const { content: cleanTips, pitfalls: globalPitfalls } = extractPitfalls(tipsText);
  
  const steps = [];
  
  // 2. 尝试按步骤分割
  // 正则匹配 "Step 1:" 或 "步骤1:" 或 "1." 开头的行
  const stepStartRegex = /(?:^|\n)\s*(?:Step|步骤)\s*(\d+)[:：]|(?:^|\n)\s*(\d+)\.\s/gim;
  
  let match;
  const indices = [];
  while ((match = stepStartRegex.exec(cleanTips)) !== null) {
      indices.push({
          index: match.index,
          num: parseInt(match[1] || match[2]),
          raw: match[0]
      });
  }
  
  if (indices.length === 0) {
      // 没分步骤，整体作为一步
      return [{ 
          stepIndex: 1, 
          name: '核心解题策略',
          description: cleanTips,
          criticalPitfalls: globalPitfalls 
      }];
  }

  // 3. 遍历索引切分文本
  for (let i = 0; i < indices.length; i++) {
      const start = indices[i].index + indices[i].raw.length;
      const end = (i + 1 < indices.length) ? indices[i+1].index : cleanTips.length;
      
      const rawContent = cleanTips.substring(start, end).trim();
      
      // 尝试从内容第一行提取标题
      const lines = rawContent.split('\n');
      let name = `步骤 ${indices[i].num}`;
      let descRaw = rawContent;
      
      if (lines[0].length < 20 && lines.length > 1) {
          name = lines[0].trim().replace(/[:：]$/, '');
          descRaw = lines.slice(1).join('\n').trim();
      }

      // 如果有步骤内的局部易错点，也可以在这里提取（如果支持的话）
      // 暂时我们将全局易错点挂载到最后一步
      let currentPitfalls = [];
      if (i === indices.length - 1 && globalPitfalls.length > 0) {
          currentPitfalls = globalPitfalls;
      }

      steps.push({
          stepIndex: indices[i].num,
          name: name,
          description: descRaw,
          criticalPitfalls: currentPitfalls
      });
  }

  return steps;
}

// 辅助：从文本块中剥离易错点
function extractPitfalls(text) {
    // 匹配 ⚠️ 或 [易错点] 开头，直到文末
    const pitfallRegex = /(?:⚠️|\[易错点\]|【易错点】|易错点[:：])\s*([\s\S]*)$/i;
    const match = text.match(pitfallRegex);
    
    let content = text;
    let pitfalls = [];
    
    if (match) {
        const rawPitfall = match[1].trim();
        pitfalls = rawPitfall.split(/[\n;；]/).map(p => p.trim()).filter(p => p.length > 1);
        content = text.replace(match[0], '').trim();
    }
    
    return { content, pitfalls };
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

  console.log(`\x1b[94m[系统] 启动 V3 题型构建引擎，扫描到 ${resultFiles.length} 个结果文件\x1b[0m`);

  for (const resultFile of resultFiles) {
    const resultFileName = path.basename(resultFile);
    const l1Name = resultFileName.replace('atlas_result_', '').replace('.md', '').trim();

    console.log(`\n\x1b[94m==================================================\x1b[0m`);
    console.log(`\x1b[1m\x1b[35m[处理中]\x1b[0m 专题: ${l1Name}`);
    
    const content = fs.readFileSync(resultFile, 'utf-8');

    try {
      // 1. 确保一级知识点 (L1) 存在 (作为兜底分类)
      const kpRes = await axios.get(`${BASE_URL}/knowledge-points`);
      let allKPs = kpRes.data;
      let l1KP = allKPs.find(k => k.name === l1Name && k.level === 1);
      if (!l1KP) {
        const res = await axios.post(`${BASE_URL}/knowledge-points`, { name: l1Name, level: 1 });
        l1KP = res.data;
        allKPs.push(l1KP);
      }

      // 2. 扫描并建立 题型 (Patterns) 和 二级知识点 (L2)
      const mapping = {
        l2: {},
        patterns: {} 
      }; 

      const summaryParts = content.split(/\[\s*SUMMARY_START\s*\]/gi);
      summaryParts.shift();

      for (const sPart of summaryParts) {
        const sBody = sPart.split(/\[\s*SUMMARY_END\s*\]/i)[0];
        const title = extractByMarkers(sBody, '[TITLE_START]', '[TITLE_END]');
        const concepts = extractByMarkers(sBody, '[CONCEPTS_START]', '[CONCEPTS_END]');
        const tips = extractByMarkers(sBody, '[TIPS_START]', '[TIPS_END]');

        // 解析策略
        const strategy = parseTipsToStrategy(tips);

        if (title) {
          const isQuestionType = title.includes('题型');

          if (isQuestionType) {
            let patternId = null;
            try {
               const pListRes = await axios.get(`${BASE_URL}/question-pattern`);
               const existingP = pListRes.data.find(p => p.name === title);
               
               if (existingP) {
                 patternId = existingP._id;
                 await axios.patch(`${BASE_URL}/question-pattern/${patternId}`, {
                   definition: concepts,
                   solvingStrategy: strategy, // 使用解析后的策略
                   coreKnowledgePoints: [l1KP._id]
                 });
               } else {
                 const newP = await axios.post(`${BASE_URL}/question-pattern`, {
                   name: title,
                   definition: concepts,
                   solvingStrategy: strategy, // 使用解析后的策略
                   coreKnowledgePoints: [l1KP._id]
                 });
                 patternId = newP.data._id;
               }
               mapping.patterns[title] = patternId;

            } catch (e) {
              console.error(`无法处理题型 Pattern: ${title}`, e.message);
            }

          } else {
             if (!title.includes(l1Name) && !title.includes('专题')) {
                let l2KP = allKPs.find(k => k.name === title && k.parentId === l1KP._id);
                if (!l2KP) {
                  const res = await axios.post(`${BASE_URL}/knowledge-points`, { 
                    name: title, level: 2, parentId: l1KP._id,
                    coreConcepts: concepts, solvingTips: tips
                  });
                  l2KP = res.data;
                  allKPs.push(l2KP);
                }
                mapping.l2[title] = l2KP._id;
             }
          }
        }
      }

      // 3. 解析题目并入库
      const questionParts = content.split(/\[\s*QUESTION_START\s*\]/gi);
      questionParts.shift(); 

      const batchList = [];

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
        let patternId = mapping.patterns[label];
        if (!patternId) {
            const fuzzyKey = Object.keys(mapping.patterns).find(k => k.startsWith(label) || label.startsWith(k));
            if (fuzzyKey) patternId = mapping.patterns[fuzzyKey];
        }

        let kpId = mapping.l2[label] || l1KP._id;

        const optionsRaw = extractField('选项');
        let options = [];
        if (optionsRaw && optionsRaw !== '/' && optionsRaw !== '无') {
            const normalized = optionsRaw.replace(/；/g, ';').replace(/\n/g, ';');
            options = normalized.split(';').map(o => o.trim()).filter(o => o);
        }

        batchList.push({
          content: extractField('题干'),
          type: extractField('题型') || 'essay',
          options: options,
          answer: extractField('答案'),
          thought: extractField('思路'),
          analysis: extractField('过程'),
          methods: extractField('思想方法').split(/[,，、]/).map(m => m.trim()).filter(m => m),
          origin: extractField('来源'),
          difficulty: 3,
          categoryTag: label,
          kpId: kpId,
          patternId: patternId
        });
      }

      if (batchList.length > 0) {
        const groups = {};
        for(const q of batchList) {
            if(!groups[q.kpId]) groups[q.kpId] = [];
            groups[q.kpId].push(q);
        }

        let totalQ = 0;
        for (const [kpId, questions] of Object.entries(groups)) {
          for (let i = 0; i < questions.length; i += BATCH_SIZE) {
            try {
              await axios.post(`${BASE_URL}/bank-questions/batch-import`, {
                kpId,
                questions: questions.slice(i, i + BATCH_SIZE)
              });
              process.stdout.write(`\x1b[32m.\x1b[0m`);
              totalQ += questions.slice(i, i + BATCH_SIZE).length;
            } catch (e) {
              process.stdout.write(`\x1b[31mx\x1b[0m`);
              console.error(`\nBatch import error: ${e.message}`);
            }
          }
        }
        console.log(`\n\x1b[1m\x1b[32m[完成]\x1b[0m 入库 ${totalQ} 道题 (含题型关联)`);
      }

    } catch (err) {
      console.error(`\n\x1b[31m[错误] 处理失败:\x1b[0m`, err.message);
    }
  }
}

main().catch(console.error);
