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
// 错题集的根目录，脚本会自动扫描该目录下的 {ID}_{Name} 文件夹
const BASE_DIR = __dirname; 

/**
 * 动态生成 Prompt，注入文件元数据
 */
function generatePrompt(meta) {
  return `
    你是一名智能助教，正在处理学生 【${meta.studentName}】 (ID: ${meta.studentId}) 的错题文件。
    来源考试/作业：【${meta.examName}】，日期：${meta.date}。

    **【解析任务】**：
    识别图片/文档中的每一道错题，提取题干、学生错误答案（如有）、正确解析（如有）以及老师批注。
    
    **【重要规则】**：
    1. **强制元数据**：输出时，【学生】、【ID】、【来源】字段必须严格使用上述提供的元数据，不要自己推断。
    2. **随堂/考试区分**：如果来源包含“随堂”、“测验”，则标记为轻量级练习；如果包含“月考”、“期末”，标记为正规考试。
    3. **结构化输出**：每一道题必须包裹在 [MISTAKE_START] 和 [MISTAKE_END] 之间。

    **【输出格式规范】**：

    [MISTAKE_START]
    【学生】: ${meta.studentName}
    【ID】: ${meta.studentId}
    【来源】: ${meta.examName}
    【日期】: ${meta.date}
    【题干】: ... (请提取完整题目文本，包含LaTeX公式)
    【错解】: ... (学生写错的内容，或标记“未作答”)
    【正解】: ... (如果文档上有标准答案或红笔订正)
    【批注】: ... (老师的手写批语)
    [MISTAKE_END]

    (如果有并在，重复上述结构)
    [VERIFY_START]
    【错题总数】: N
    [VERIFY_END]
`;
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
    console.error('上传失败:', error.response?.data || error.message);
    throw error;
  }
}

async function parseWithStream(fileId, writeStream, prompt, continueFrom = null) {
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
              ? `扫描中断。请从以下内容【无缝继续】往下解析，直到输出 [VERIFY_START]：\n\n${continueFrom}`
              : prompt 
          }
        ]
      }
    ],
    temperature: 0.1,
    max_output_tokens: 32768,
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
  
  // 1. 扫描学生目录 (格式: ID_姓名)
  const studentFolders = fs.readdirSync(BASE_DIR).filter(f => {
    return fs.statSync(path.join(BASE_DIR, f)).isDirectory() && f.includes('_');
  });

  console.log(`\x1b[96m[错题解析引擎] 扫描到 ${studentFolders.length} 个学生目录\x1b[0m`);

  for (const folder of studentFolders) {
    // 解析目录名: 654321_张三
    const [studentId, studentName] = folder.split('_');
    if (!studentId || !studentName) continue;

    const folderPath = path.join(BASE_DIR, folder);
    
    // 2. 扫描文件 (格式: 考试名_时间.pdf/jpg)
    // 支持 pdf, jpg, png, jpeg
    const files = fs.readdirSync(folderPath).filter(f => 
      /\.(pdf|jpg|jpeg|png)$/i.test(f)
    );

    console.log(`\n\x1b[94m>>> 处理学生: ${studentName} (${studentId}) - ${files.length} 个文件\x1b[0m`);

    for (const file of files) {
        // 解析文件名: 期中考试_20251010.pdf
        const ext = path.extname(file);
        const baseName = path.basename(file, ext);
        const parts = baseName.split('_');
        
        let examName = baseName;
        let examDate = '未知日期';

        // 尝试提取日期 (假设最后一段是 YYYYMMDD)
        const possibleDate = parts[parts.length - 1];
        if (/^20\d{6}$/.test(possibleDate)) {
            examDate = possibleDate;
            examName = parts.slice(0, -1).join('_');
        }

        const metadata = {
            studentId,
            studentName,
            examName,
            date: examDate,
            fileName: file
        };

        const resultFileName = `parsed_${baseName}.md`;
        const resultFile = path.join(folderPath, resultFileName);
        const fileIdCache = path.join(folderPath, `fid_${baseName}.txt`);

        // 跳过已处理
        if (fs.existsSync(resultFile) && fs.statSync(resultFile).size > 100) {
            console.log(`\x1b[90m  [跳过] ${file} (已解析)\x1b[0m`);
            continue;
        }

        console.log(`\x1b[96m  [解析中] ${examName} (${examDate})\x1b[0m`);

        try {
            let fileId = '';
            if (fs.existsSync(fileIdCache)) {
                fileId = fs.readFileSync(fileIdCache, 'utf8').trim();
            } else {
                process.stdout.write(`    上传文件...`);
                fileId = await uploadFile(path.join(folderPath, file));
                fs.writeFileSync(fileIdCache, fileId);
                process.stdout.write(`Done\n`);
            }

            const writeStream = fs.createWriteStream(resultFile);
            const prompt = generatePrompt(metadata);
            
            // 写入头部元数据，方便 ingest 脚本读取
            writeStream.write(`<!-- METADATA
${JSON.stringify(metadata, null, 2)}
-->\n\n`);

            let lastContext = null;
            let isDone = false;
            let retries = 10;

            while (!isDone && retries > 0) {
                lastContext = await parseWithStream(fileId, writeStream, prompt, lastContext);
                const currentContent = fs.readFileSync(resultFile, 'utf-8');
                if (currentContent.includes('[VERIFY_START]')) isDone = true;
                else {
                    console.log(`\n\x1b[33m    ...翻页继续...\x1b[0m`);
                    retries--;
                    await new Promise(r => setTimeout(r, 2000));
                }
            }
            writeStream.end();
            console.log(isDone ? `\n    \x1b[32m[完成]\x1b[0m` : `\n    \x1b[31m[中断]\x1b[0m`);

        } catch (e) {
            console.error(`\n    \x1b[31m[失败] ${e.message}\x1b[0m`);
        }
    }
  }
}

main().catch(console.error);