/**
 * 阿里云 OCR 试卷切题识别 API 测试脚本
 *
 * 功能：使用 RecognizeEduPaperCut 接口进行试卷切题识别
 * API 文档：https://help.aliyun.com/zh/ocr/developer-reference/api-ocr-api-2021-07-07-recognizeedupapercut
 *
 * 安装依赖：
 * pnpm add @alicloud/ocr20210707 @alicloud/openapi-client
 *
 * 使用方法：
 * node backend/scripts/aliyun-paper-cut-test.js
 * 或设置环境变量：
 * CUT_TYPE=answer IMAGE_TYPE=scan node backend/scripts/aliyun-paper-cut-test.js
 */

const axios = require('axios');
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

// ==========================================
// 配置区域
// ==========================================
const CONFIG = {
  // 阿里云访问凭证 (从 .env 加载)
  accessKeyId: process.env.ALI_ACCESS_KEY_ID,
  accessKeySecret: process.env.ALI_ACCESS_KEY_SECRET,

  // API 配置
  regionId: 'cn-hangzhou', // 默认区域
  endpoint: 'ocr-api.cn-hangzhou.aliyuncs.com', // API 端点

  // 切题类型: question - 题目, answer - 答案
  cutType: process.env.CUT_TYPE || 'question',

  // 图片类型: scan - 扫描图, photo - 实拍图
  imageType: process.env.IMAGE_TYPE || 'scan',

  // 年级学科 (可选)
  // 可选值: default, Math, PrimarySchool_Math, JHighSchool_Math, Chinese, English, Physics, Chemistry, etc.
  subject: process.env.SUBJECT || 'Math',

  // 是否输出原图坐标信息
  outputOricoord: process.env.OUTPUT_ORICOORD === 'true',

  // 测试图片 URL (与 localImagePath 二选一)
  imageUrl: process.env.TEST_IMAGE_URL || 'https://zhaokao-exam.oss-cn-hangzhou.aliyuncs.com/test/test1-1.jpg',

  // 本地图片路径 (与 imageUrl 二选一)
  localImagePath: process.env.LOCAL_IMAGE_PATH || '',

  // 输出选项
  saveResult: true,
  resultPath: path.join(__dirname, './paper-cut-result.json'),
};
// ==========================================

/**
 * 阿里云 RPC 风格签名计算
 * 参考：https://help.aliyun.com/zh/ocr/developer-reference/api-ocr-api-2021-07-07-recognizeedupapercut
 */
class AliyunOCRSigner {
  constructor(accessKeyId, accessKeySecret) {
    this.accessKeyId = accessKeyId;
    this.accessKeySecret = accessKeySecret;
  }

  /**
   * 生成 RPC 签名
   * @param {string} method - HTTP 方法 (GET/POST)
   * @param {object} params - 请求参数
   * @returns {string} 签名后的查询字符串
   */
  signRPC(method, params) {
    // 参数按字典序排序
    const sortedParams = Object.keys(params).sort();
    const queryParts = [];

    sortedParams.forEach(key => {
      const value = params[key];
      if (value !== undefined && value !== null) {
        queryParts.push(`${this.percentEncode(key)}=${this.percentEncode(String(value))}`);
      }
    });

    const query = queryParts.join('&');

    // 构造待签名字符串
    const stringToSign = `${method}&${this.percentEncode('/')}&${this.percentEncode(query)}`;

    // 计算签名
    const crypto = require('crypto');
    const signature = crypto
      .createHmac('sha1', this.accessKeySecret + '&')
      .update(stringToSign)
      .digest('base64');

    return `${query}&Signature=${this.percentEncode(signature)}`;
  }

  /**
   * URL 编码 (RFC 3986)
   */
  percentEncode(str) {
    return encodeURIComponent(str)
      .replace(/\!/g, '%21')
      .replace(/\'/g, '%27')
      .replace(/\*/g, '%2A')
      .replace(/\(/g, '%28')
      .replace(/\)/g, '%29');
  }
}

/**
 * 试卷切题识别类
 */
class PaperCutRecognizer {
  constructor(config) {
    this.config = config;
    this.signer = new AliyunOCRSigner(config.accessKeyId, config.accessKeySecret);

    if (!config.accessKeyId || !config.accessKeySecret) {
      throw new Error('阿里云访问凭证未设置，请在 .env 中配置 ALI_ACCESS_KEY_ID 和 ALI_ACCESS_KEY_SECRET');
    }
  }

  /**
   * 通过图片 URL 进行识别
   * @param {string} imageUrl - 图片 URL
   * @returns {Promise<object>} 识别结果
   */
  async recognizeByUrl(imageUrl) {
    const params = {
      Action: 'RecognizeEduPaperCut',
      Version: '2021-07-07',
      Format: 'JSON',
      AccessKeyId: this.config.accessKeyId,
      SignatureMethod: 'HMAC-SHA1',
      SignatureVersion: '1.0',
      SignatureNonce: this.generateNonce(),
      Timestamp: this.getTimestamp(),
      Url: imageUrl,
      CutType: this.config.cutType,
      ImageType: this.config.imageType,
      Subject: this.config.subject,
      OutputOricoord: this.config.outputOricoord,
    };

    return this.makeRequest(params);
  }

  /**
   * 通过本地图片进行识别
   * @param {string} filePath - 本地图片路径
   * @returns {Promise<object>} 识别结果
   */
  async recognizeByFile(filePath) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`文件不存在: ${filePath}`);
    }

    const imageBuffer = fs.readFileSync(filePath);

    const params = {
      Action: 'RecognizeEduPaperCut',
      Version: '2021-07-07',
      Format: 'JSON',
      AccessKeyId: this.config.accessKeyId,
      SignatureMethod: 'HMAC-SHA1',
      SignatureVersion: '1.0',
      SignatureNonce: this.generateNonce(),
      Timestamp: this.getTimestamp(),
      CutType: this.config.cutType,
      ImageType: this.config.imageType,
      Subject: this.config.subject,
      OutputOricoord: this.config.outputOricoord,
    };

    // 对于文件上传，需要将图片数据放在请求体中
    return this.makeRequestWithBody(params, imageBuffer);
  }

  /**
   * 发送 GET 请求 (URL 方式)
   */
  async makeRequest(params) {
    const queryString = this.signer.signRPC('GET', params);
    const url = `https://${this.config.endpoint}/?${queryString}`;

    console.log(`请求 URL: ${url.replace(this.config.accessKeySecret, '****')}`);

    try {
      const response = await axios.get(url, {
        timeout: 30000,
        headers: {
          'Accept': 'application/json',
        },
      });

      return this.handleResponse(response);
    } catch (error) {
      return this.handleError(error);
    }
  }

  /**
   * 发送 POST 请求 (Body 方式，用于文件上传)
   */
  async makeRequestWithBody(params, imageBuffer) {
    // POST 请求时，body 参数不参与签名
    const queryString = this.signer.signRPC('POST', params);
    const url = `https://${this.config.endpoint}/?${queryString}`;

    console.log(`请求 URL (POST): ${url.replace(this.config.accessKeySecret, '****')}`);
    console.log(`图片大小: ${(imageBuffer.length / 1024).toFixed(2)} KB`);

    try {
      const response = await axios.post(url, imageBuffer, {
        timeout: 30000,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Accept': 'application/json',
        },
      });

      return this.handleResponse(response);
    } catch (error) {
      return this.handleError(error);
    }
  }

  /**
   * 处理响应
   */
  handleResponse(response) {
    console.log('\n✅ 请求成功');
    console.log(`Status: ${response.status}`);

    const result = response.data;

    // 检查是否有错误码
    if (result.Code && result.Code !== '200') {
      console.warn(`⚠️  API 返回错误码: ${result.Code} - ${result.Message}`);
      return { success: false, error: { code: result.Code, message: result.Message }, data: result };
    }

    // 解析 Data 字段 (可能是 JSON 字符串)
    if (result.Data) {
      try {
        const parsedData = JSON.parse(result.Data);
        result.Data = parsedData;

        // 打印识别结果摘要
        this.printSummary(parsedData);
      } catch (e) {
        console.warn('⚠️  Data 字段解析失败');
      }
    }

    return { success: true, data: result };
  }

  /**
   * 处理错误
   */
  handleError(error) {
    console.error('\n❌ 请求失败');

    if (error.response) {
      console.error(`Status: ${error.response.status}`);
      console.error('Data:', JSON.stringify(error.response.data, null, 2));
      return {
        success: false,
        error: {
          status: error.response.status,
          data: error.response.data
        }
      };
    } else if (error.request) {
      console.error('网络错误或超时');
      return { success: false, error: { message: error.message } };
    } else {
      console.error('请求配置错误:', error.message);
      return { success: false, error: { message: error.message } };
    }
  }

  /**
   * 打印识别结果摘要
   */
  printSummary(data) {
    console.log('\n📊 识别结果摘要:');
    console.log('─'.repeat(50));

    if (data.page_list && data.page_list.length > 0) {
      data.page_list.forEach((page, idx) => {
        console.log(`\n📄 页面 ${idx + 1}:`);
        console.log(`   - 尺寸: ${page.orgWidth} x ${page.orgHeight} (原始)`);
        console.log(`   - 尺寸: ${page.width} x ${page.height} (矫正后)`);
        console.log(`   - 旋转角度: ${page.angle}°`);

        if (page.subject_list && page.subject_list.length > 0) {
          console.log(`   - 识别到 ${page.subject_list.length} 个题目/答案:`);

          page.subject_list.forEach((subject, qIdx) => {
            const qNum = subject.ids ? subject.ids.join(',') : '?';
            const textPreview = subject.text ? subject.text.substring(0, 50) + '...' : '(无文本)';
            const isMulti = subject.is_multipage ? ' [跨页]' : '';

            console.log(`     ${qIdx + 1}. 题号 ${qNum}${isMulti}`);
            console.log(`        ${textPreview}`);
          });
        }
      });
    }

    console.log('\n' + '─'.repeat(50));
  }

  /**
   * 生成随机数
   */
  generateNonce() {
    return Math.random().toString(36).substring(2, 15) + Date.now();
  }

  /**
   * 获取 ISO 8601 时间戳
   */
  getTimestamp() {
    return new Date().toISOString();
  }
}

// ==========================================
// 主执行流程
// ==========================================
(async function main() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║       阿里云 OCR 试卷切题识别 API 测试                       ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  // 检查配置
  if (!CONFIG.accessKeyId || !CONFIG.accessKeySecret) {
    console.error('❌ 错误: 请在 .env 文件中配置以下变量:');
    console.error('   - ALI_ACCESS_KEY_ID');
    console.error('   - ALI_ACCESS_KEY_SECRET');
    process.exit(1);
  }

  console.log('配置信息:');
  console.log(`  - 切题类型: ${CONFIG.cutType} (question:题目, answer:答案)`);
  console.log(`  - 图片类型: ${CONFIG.imageType} (scan:扫描图, photo:实拍图)`);
  console.log(`  - 年级学科: ${CONFIG.subject}`);
  console.log(`  - 输出原图坐标: ${CONFIG.outputOricoord}`);
  console.log(`  - 区域: ${CONFIG.regionId}\n`);

  try {
    const recognizer = new PaperCutRecognizer(CONFIG);
    let result;

    if (CONFIG.localImagePath) {
      console.log(`📁 使用本地图片: ${CONFIG.localImagePath}`);
      result = await recognizer.recognizeByFile(CONFIG.localImagePath);
    } else {
      console.log(`🔗 使用图片 URL: ${CONFIG.imageUrl}`);
      result = await recognizer.recognizeByUrl(CONFIG.imageUrl);
    }

    // 保存结果到文件
    if (CONFIG.saveResult && result.success) {
      fs.writeFileSync(
        CONFIG.resultPath,
        JSON.stringify(result.data, null, 2),
        'utf-8'
      );
      console.log(`\n💾 结果已保存到: ${CONFIG.resultPath}`);
    }

    console.log('\n✅ 测试完成');
    process.exit(result.success ? 0 : 1);

  } catch (error) {
    console.error('\n❌ 程序异常:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
})();
