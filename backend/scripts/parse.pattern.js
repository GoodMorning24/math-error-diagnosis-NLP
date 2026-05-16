const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');

// Load environment variables
const envPath = path.join(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  const envConfig = fs.readFileSync(envPath, 'utf8');
  envConfig.split('\n').forEach(line => {
    const [key, value] = line.split('=');
    if (key && value) process.env[key.trim()] = value.trim();
  });
}

const API_KEY = process.env.DOUBAO_API_KEY;
const MODEL_ID = process.env.DOUBAO_ENDPOINT_ID || 'doubao-seed-1-8-251228'; 
const BASE_URL = 'https://ark.cn-beijing.volces.com/api/v3';
const BASE_DIR = '/Users/aibokalv/Mycode/zhaokao-exam/test/数学/2026年高考数学知识梳理（全国通用）';

const STREAM_PATTERN_PARSER = `
    你是一名资深的高考数学教研员，正在构建一个智能化的【题型数据库】。
    你的任务是无损扫描 PDF，将内容转化为符合“题型-解题图纸”架构的 Markdown 数据。

    **【解析核心逻辑】：**
    文档通常按“题型板块”组织（如：题型1、题型2...）。请对每一个题型板块执行以下操作：

    1. **题型定义 ([SUMMARY] 块)**：
       - **标题**：提取题型名称（如“题型1 等差数列的基本量运算”）。
       - **特征/定义 ([CONCEPTS])**：提取该题型的识别特征（例如：“已知等差数列前n项和，求通项”、“知三求二”等）以及核心公式。
       - **解题图纸 ([TIPS])**：这是最关键的部分！请总结该题型的**标准解题步骤**（通法）。
         * 格式要求：请按 "Step 1: ...; Step 2: ...;" 的逻辑描述。
         * 必须包含**易错点**警示（标记为 ⚠️）。

    2. **原子题目 ([QUESTION] 块)**：
       - 输出该题型下的所有例题和变式题。
       - 标签必须包含题型名称，以便系统关联。

    **【输出格式规范】（严格遵守）：**

    [SUMMARY_START]
    [TITLE_START] 题型X 题型名称 [TITLE_END]
    [CONCEPTS_START]
    这里填写题型的识别特征、核心公式、考察方向。
    [CONCEPTS_END]
    [TIPS_START]
    Step 1: 设首项 a1 和公差 d。
    Step 2: 根据题意列出关于 a1 和 d 的方程组。
    Step 3: 解方程组得到基本量。
    ⚠️易错点: 注意验证公差 d 是否为 0。
    [TIPS_END]
    [SUMMARY_END]

    [QUESTION_START]
    【题型】: choice/fill/essay
    【标签】: 题型X 题型名称
    【题干】: ...
    【选项】: ... (如果是选择题)
    【答案】: ...
    【思路】: ...
    【过程】: ...
    【思想方法】: 方程思想, 转化化归...
    【来源】: ...
    [QUESTION_END]

    (循环直到文档结束)
    [VERIFY_START]
    【文档题目总数】: N
    [VERIFY_END]
`;

function getAllFiles(dirPath, arrayOfFiles) {
  const files = fs.readdirSync(dirPath);
  arrayOfFiles = arrayOfFiles || [];

  files.forEach(function(file) {
    if (fs.statSync(path.join(dirPath, file)).isDirectory()) {
      arrayOfFiles = getAllFiles(path.join(dirPath, file), arrayOfFiles);
    } else {
      arrayOfFiles.push(path.join(dirPath, file));
    }
  });

  return arrayOfFiles;
}

async function uploadFile(filePath) {
  const form = new FormData();
  form.append('file', fs.createReadStream(filePath));
  form.append('purpose', 'user_data');
  try {
    const response = await axios.post(`${BASE_URL}/files`, form, {
      headers: { ...form.getHeaders(), 'Authorization': `Bearer ${API_KEY}` }
    });
    return response.data.id;
  } catch (error) {
    console.error('上传文件失败:', error.response?.data || error.message);
    throw error;
  }
}

async function parseWithStream(fileId, writeStream, continueFrom = null) {
  const payload = {
    model: MODEL_ID,
    input: [
      {
        role: 'user',
        content: [
          { type: 'input_file', file_id: fileId },
          { 
            type: 'input_text', 
            text: continueFrom 
              ? `扫描中断。请从以下内容【无缝继续】往下解析题型，严禁重复，直到输出 [VERIFY_START]：\n\n${continueFrom}`
              : STREAM_PATTERN_PARSER 
          }
        ]
      }
    ],
    temperature: 0.1,
    max_output_tokens: 65536,
    stream: true
  };

  try {
    const response = await axios.post(`${BASE_URL}/responses`, payload, {
      headers: { 
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json' 
      },
      responseType: 'stream',
      timeout: 60 * 60 * 1000
    });

    return new Promise((resolve, reject) => {
      let lineBuffer = '';
      let lastContextLines = []; 

      response.data.on('data', chunk => {
        lineBuffer += chunk.toString();
        let lines = lineBuffer.split('\n');
        lineBuffer = lines.pop(); 

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;
          const dataStr = trimmed.slice(6).trim();
          if (dataStr === '[DONE]') {
            resolve(lastContextLines.join('\n'));
            return;
          }
          try {
            const json = JSON.parse(dataStr);
            let content = json.delta || json.choices?.[0]?.delta?.content || "";
            if (content) {
              process.stdout.write(content);
              writeStream.write(content);
              if (content.includes('\n')) {
                const parts = content.split('\n');
                lastContextLines = [...lastContextLines, ...parts].slice(-10);
              } else {
                if (lastContextLines.length === 0) lastContextLines.push("");
                lastContextLines[lastContextLines.length - 1] += content;
              }
            }
          } catch (e) {}
        }
      });
      response.data.on('end', () => resolve(lastContextLines.join('\n')));
      response.data.on('error', reject);
    });
  } catch (error) {
    throw error;
  }
}

async function main() {
  if (!API_KEY) return console.error('错误: 未找到 DOUBAO_API_KEY');
  if (!fs.existsSync(BASE_DIR)) return console.error(`目录不存在: ${BASE_DIR}`);

  const allFiles = getAllFiles(BASE_DIR);
  const targetFiles = allFiles.filter(f => f.includes('解析版') && f.endsWith('.pdf'));

  console.log(`\x1b[95m[V3 题型引擎] 深度扫描完成，发现 ${targetFiles.length} 个任务\x1b[0m`);

  for (const fullPath of targetFiles) {
    const folderPath = path.dirname(fullPath);
    const fileName = path.basename(fullPath);
    
    const nameMatch = fileName.match(/专题\d+\s+(.*?)(?:\（|\(|（|\(|解析版|\.pdf|$)/);
    const kpName = nameMatch ? nameMatch[1].trim() : fileName.replace('.pdf', '');
    
    const resultFile = path.join(folderPath, `atlas_result_${kpName}.md`);
    const fileIdCache = path.join(folderPath, `atlas_file_id_${kpName}.txt`);

    if (fs.existsSync(resultFile)) {
        const stats = fs.statSync(resultFile);
        if (stats.size > 100) {
            console.log(`\x1b[90m[跳过] ${kpName}\x1b[0m`);
            continue;
        }
    }

    console.log(`\n\x1b[95m>>> 开始构建题型图谱: ${kpName} <<<
\x1b[0m`);

    try {
      let fileId = '';
      if (fs.existsSync(fileIdCache)) {
        fileId = fs.readFileSync(fileIdCache, 'utf8').trim();
        console.log(`[复用文件ID] ${fileId}`);
      } else {
        process.stdout.write(`[上传PDF]...`);
        fileId = await uploadFile(fullPath);
        fs.writeFileSync(fileIdCache, fileId);
        process.stdout.write(`Done (${fileId})\n`);
      }

      const writeStream = fs.createWriteStream(resultFile);
      writeStream.write(`# 知识点: ${kpName} (V3 Pattern Mode)\n\n`);
      
      let lastContext = null;
      let isDone = false;
      let retries = 15;

      while (!isDone && retries > 0) {
        lastContext = await parseWithStream(fileId, writeStream, lastContext);
        const currentContent = fs.readFileSync(resultFile, 'utf-8');
        if (currentContent.includes('[VERIFY_START]')) {
          isDone = true;
        } else {
          console.log(`\n\x1b[33m--- 自动翻页 (剩余 ${retries}) ---\n\x1b[0m`);
          retries--;
          await new Promise(r => setTimeout(r, 2000));
        }
      }
      writeStream.end();
      if (isDone) console.log(`\n\x1b[32m[完成] 题型图谱构建成功\n\x1b[0m`);
      else console.log(`\n\x1b[31m[中断] 文档可能未完全扫描\n\x1b[0m`);

    } catch (e) {
      console.error(`\n[失败] ${e.message}`);
    }
  }
}

main().catch(console.error);