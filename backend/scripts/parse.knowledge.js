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

const STREAM_ATLAS_PARSER = `
    你是一台顶级的高性能教学资料无损扫描仪。你的唯一任务是遍历 PDF 文档，将其中的内容 100% 完整地转化为结构化 Markdown。
    
    **【极其重要的解析逻辑】：**
    文档是按“题型板块”组织的（如：题型1、题型2...）。你必须对【每一个】题型板块执行以下输出序列：
    1. **识别板块**：找到题型标题（如“题型1 XXX”）。
    2. **同步总结**：立即提取该题型专属的【解题大招/知识说明】，并严格按 [SUMMARY_START] 格式输出。必须拆分 [CONCEPTS_START]（定义/公式）和 [TIPS_START]（技巧/总结）。
    3. **同步题目**：紧接着输出该题型下的【所有】题目，每道题使用 [QUESTION_START] 块。
    4. **循环往复**：完成上述序列后，再寻找下一个题型标题，重复执行，直到文档末尾。
    
    **【严禁违反的准则】：**
    - **严禁省略**：必须从第 1 道题输出到最后一道题。严禁使用“此处略”、“同上”、“见题型X”等任何形式的删减。
    - **禁止归纳**：不准总结文档内容，不准修改原话。你的目标是“机械转录”。
    - **LaTeX 100% 覆盖**：文档中所有的数学符号、公式、矩阵、方程组必须完整转化为标准 LaTeX。
    
    **【格式规范】：**
    每个题型板块的输出结构：
    
    [SUMMARY_START]
    [TITLE_START] 题型标题 [TITLE_END]
    [CONCEPTS_START] 核心概念/公式 [CONCEPTS_END]
    [TIPS_START] 解题技巧/大招 [TIPS_END]
    [SUMMARY_END]
    
    [QUESTION_START]
    【题型】: choice/fill/essay
    【标签】: 题型X 名称
    【题干】: ...
    【选项】: ...
    【思路】: ...
    【过程】: ...
    【答案】: ...
    【思想方法】: ...
    【来源】: ...
    [QUESTION_END]
    
    (重复输出上述结构...)
    
    全部结束后输出 [VERIFY_START] 块进行题目总数自查。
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
              ? `你刚才的扫描在中途截断了。请从以下内容【无缝继续】往下转录，严禁重复输出，严禁总结，直接输出下一部分，直到输出 [VERIFY_START] 块：\n\n${continueFrom}`
              : STREAM_ATLAS_PARSER 
          }
        ]
      }
    ],
    temperature:0,
    max_output_tokens:65536,
    stream: true
  };

  try {
    const response = await axios.post(`${BASE_URL}/responses`, payload, {
      headers: { 
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json' 
      },
      responseType: 'stream',
      timeout: 30 * 60 * 1000
    });

    return new Promise((resolve, reject) => {
      let lineBuffer = '';
      let lastFiveLines = []; 

      response.data.on('data', chunk => {
        lineBuffer += chunk.toString();
        let lines = lineBuffer.split('\n');
        lineBuffer = lines.pop(); 

        for (const line of lines) {
          const trimmedLine = line.trim();
          if (!trimmedLine.startsWith('data: ')) continue;
          const dataStr = trimmedLine.slice(6).trim();
          if (dataStr === '[DONE]') {
            resolve(lastFiveLines.join('\n'));
            return;
          }
          try {
            const json = JSON.parse(dataStr);
            let content = json.delta || json.choices?.[0]?.delta?.content || "";
            if (content) {
              process.stdout.write(content);
              writeStream.write(content);
              if (content.includes('\n')) {
                const newLines = content.split('\n');
                lastFiveLines = [...lastFiveLines, ...newLines].slice(-5);
              } else {
                if (lastFiveLines.length === 0) lastFiveLines.push("");
                lastFiveLines[lastFiveLines.length - 1] += content;
              }
            }
          } catch (e) {}
        }
      });
      response.data.on('end', () => resolve(lastFiveLines.join('\n')));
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

  console.log(`\x1b[94m[知识点引擎] 深度扫描完成，发现 ${targetFiles.length} 个目标文件\x1b[0m`);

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

    console.log(`\n\x1b[94m==================================================\x1b[0m`);
    console.log(`\x1b[1m\x1b[32m[知识点]\x1b[0m ${kpName}`);

    try {
      let fileId = '';
      if (fs.existsSync(fileIdCache)) {
        fileId = fs.readFileSync(fileIdCache, 'utf8').trim();
        console.log(`\x1b[33m[步骤1] 使用缓存的 FileID: ${fileId}\x1b[0m`);
      } else {
        process.stdout.write(`\x1b[36m[步骤1] 正在上传文件...\x1b[0m`);
        fileId = await uploadFile(fullPath);
        fs.writeFileSync(fileIdCache, fileId);
        process.stdout.write(`\x1b[32m 完成 ✓\x1b[0m\n`);
      }

      console.log(`\x1b[36m[步骤2] 启动流式扫描引擎...\x1b[0m`);
      const writeStream = fs.createWriteStream(resultFile);
      writeStream.write(`# 知识点: ${kpName}\n\n`);
      
      let lastContext = null;
      let isDone = false;
      let retries = 10;

      while (!isDone && retries > 0) {
        lastContext = await parseWithStream(fileId, writeStream, lastContext);
        const finalContent = fs.readFileSync(resultFile, 'utf-8');
        if (finalContent.includes('[VERIFY_START]')) {
          isDone = true;
        } else {
          console.log(`\n\x1b[33m[系统] 输出截断，请求接力扫描...\n\x1b[0m`);
          retries--;
        }
      }
      writeStream.end();
      if (isDone) console.log(`\n\x1b[1m\x1b[32m[成功]\x1b[0m \"${kpName}\" 扫描完成`);
      else console.log(`\n\x1b[1m\x1b[31m[警告]\x1b[0m \"${kpName}\" 扫描未完全结束`);
    } catch (e) {
      console.error(`\n\x1b[31m[错误] 处理 ${kpName} 终止:\x1b[0m`, e.message);
    }
  }
}

main().catch(console.error);
