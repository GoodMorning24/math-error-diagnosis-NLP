项目名称: AI试卷批阅系统
项目类型: Vue 3 + NestJS 多LLM试卷批阅平台
架构模式: 前后端分离 + 微服务架构 + 批处理队列
核心功能: 试卷上传、题目识别、多LLM并行批阅、结果对比与统计分析

🏗️ 技术架构
前端架构 (Frontend)
框架: Vue 3.3+ (Composition API + <script setup>)

构建工具: Vite 4.5+

语言: TypeScript 5.2+

状态管理: Pinia 2.1+

路由: Vue Router 4.2+

UI组件库: Element Plus 2.12+ + 定制化批阅界面

样式方案: Tailwind CSS 3.3+ + SCSS

文件处理:

pdfjs-dist (PDF解析)

jspdf (PDF生成)

html2canvas (试卷截图)

图表库: ECharts 5.4+ (数据可视化)

HTTP客户端: Axios 1.6+ (带拦截器)

工具库:

@vueuse/core (组合式API工具集)

lodash-es (工具函数库)

dayjs (日期处理)

vue-i18n (国际化)

后端架构 (Backend)
核心框架: NestJS 10.0+ (Node.js)

语言: TypeScript 5.1+

数据库:

MongoDB 6.3+ (主数据存储)

Redis 7.0+ (缓存和队列)

任务队列: BullMQ 4.8+ (Redis队列)

文件处理:

Multer (文件上传)

pdf-parse (PDF解析)

sharp (图片处理)

tesseract.js (OCR文字识别)

LLM集成:

OpenAI API (GPT-4/GPT-4o)

阿里云通义千问

百度文心一言

智谱GLM

本地LLM (Ollama)

API文档: Swagger/OpenAPI 3.0

云存储: 阿里云OSS/腾讯云COS

📁 项目结构规范
text
ai-exam-grading/
├── frontend/                    # 前端应用
│   ├── src/
│   │   ├── components/         # 通用组件
│   │   │   ├── layout/        # 布局组件
│   │   │   ├── grading/       # 批阅相关组件
│   │   │   ├── upload/        # 上传组件
│   │   │   └── visualization/ # 可视化组件
│   │   ├── views/             # 页面组件
│   │   │   ├── exam/          # 试卷管理
│   │   │   ├── grading/       # 批阅页面
│   │   │   ├── analysis/      # 统计分析
│   │   │   └── settings/      # 系统设置
│   │   ├── stores/            # Pinia状态管理
│   │   │   ├── exam.store.ts  # 试卷状态
│   │   │   ├── grading.store.ts # 批阅状态
│   │   │   └── user.store.ts  # 用户状态
│   │   ├── services/          # API服务层
│   │   │   ├── api/           # API接口
│   │   │   └── websocket/     # WebSocket服务
│   │   ├── utils/             # 工具函数
│   │   │   ├── file.utils.ts  # 文件处理
│   │   │   ├── grading.utils.ts # 批阅工具
│   │   │   └── validation.utils.ts # 验证工具
│   │   ├── types/             # 类型定义
│   │   ├── assets/            # 静态资源
│   │   │   ├── styles/        # 全局样式
│   │   │   └── images/        # 图片资源
│   │   └── locales/           # 国际化
│   ├── shared/                # 前端共享类型
│   └── package.json
├── backend/                     # 后端应用
│   ├── src/
│   │   ├── modules/           # 功能模块
│   │   │   ├── exam/          # 试卷模块
│   │   │   ├── grading/       # 批阅模块
│   │   │   ├── llm/           # LLM服务模块
│   │   │   ├── queue/         # 队列模块
│   │   │   └── statistics/    # 统计模块
│   │   ├── core/              # 核心模块
│   │   │   ├── filters/       # 异常过滤器
│   │   │   ├── interceptors/  # 拦截器
│   │   │   ├── guards/        # 守卫
│   │   │   └── decorators/    # 自定义装饰器
│   │   ├── common/            # 通用模块
│   │   │   ├── dto/           # 数据传输对象
│   │   │   ├── entities/      # 数据库实体
│   │   │   ├── interfaces/    # 接口定义
│   │   │   └── constants/     # 常量定义
│   │   ├── processors/        # 队列处理器
│   │   │   ├── grading.processor.ts # 批阅处理器
│   │   │   └── ocr.processor.ts     # OCR处理器
│   │   ├── services/          # 业务服务层
│   │   │   ├── llm/           # LLM服务
│   │   │   ├── ocr/           # OCR服务
│   │   │   └── storage/       # 存储服务
│   │   ├── config/            # 配置文件
│   │   └── utils/             # 工具函数
│   ├── uploads/               # 上传文件存储
│   │   ├── exams/             # 试卷文件
│   │   └── results/           # 批阅结果
│   └── package.json
├── shared/                      # 全局共享类型
├── docker/                      # Docker配置
├── scripts/                     # 部署脚本
└── docs/                        # 项目文档
🔧 开发环境配置
端口配置
前端开发服务器: http://localhost:3000

后端API服务: http://localhost:3001

Redis: localhost:6379

MongoDB: localhost:27017

API文档: http://localhost:3001/api/docs

环境变量 (.env)
env
# 应用配置
PORT=3001
NODE_ENV=development
API_PREFIX=/api
FRONTEND_URL=http://localhost:3000

# 数据库
MONGODB_URI=mongodb://localhost:27017/ai_exam_grading
REDIS_URL=redis://localhost:6379

# 文件上传
MAX_FILE_SIZE=50MB
UPLOAD_DIR=./uploads

# LLM配置 (多服务商)
OPENAI_API_KEY=your_openai_key
OPENAI_BASE_URL=https://api.openai.com/v1

ALIYUN_QWEN_API_KEY=your_aliyun_key
ALIYUN_QWEN_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1

BAIDU_WENXIN_API_KEY=your_baidu_key
BAIDU_WENXIN_SECRET_KEY=your_baidu_secret

ZHIPU_GLM_API_KEY=your_zhipu_key

# OCR服务
TESSERACT_PATH=./tesseract
OCR_LANGUAGES=chi_sim+eng

# 云存储 (可选)
OSS_ACCESS_KEY_ID=your_oss_key
OSS_ACCESS_KEY_SECRET=your_oss_secret
OSS_BUCKET=your_bucket
OSS_REGION=oss-cn-hangzhou

# JWT认证
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=7d
📝 数据模型设计
核心实体
typescript
// 试卷实体
interface Exam {
  _id: ObjectId;
  name: string;
  description?: string;
  subject: string;           // 科目
  grade: string;            // 年级
  examType: 'midterm' | 'final' | 'quiz' | 'homework';
  totalScore: number;
  questions: Question[];     // 题目列表
  answerKey?: AnswerKey;     // 参考答案
  uploadedBy: ObjectId;      // 上传用户
  createdAt: Date;
  updatedAt: Date;
}

// 题目实体
interface Question {
  _id: ObjectId;
  examId: ObjectId;
  number: number;           // 题号
  type: 'choice' | 'short_answer' | 'essay' | 'calculation';
  content: string;          // 题目内容
  maxScore: number;         // 满分
  correctAnswer?: string;   // 参考答案
  scoringCriteria?: string; // 评分标准
  imageUrl?: string;        // 题目图片
}

// 学生答卷实体
interface StudentAnswer {
  _id: ObjectId;
  examId: ObjectId;
  studentId: string;        // 学号
  studentName: string;
  answerSheet: AnswerItem[]; // 答题内容
  totalScore?: number;
  gradedBy: 'human' | 'ai';
  status: 'pending' | 'grading' | 'completed' | 'reviewed';
  createdAt: Date;
}

// 批阅结果实体
interface GradingResult {
  _id: ObjectId;
  answerId: ObjectId;
  questionId: ObjectId;
  llmProvider: 'openai' | 'qwen' | 'wenxin' | 'glm';
  model: string;            // 使用的模型
  score: number;            // 得分
  feedback: string;         // 评语
  reasoning?: string;       // 评分理由
  confidence: number;       // 置信度
  metadata: Record<string, any>;
  gradedAt: Date;
}

// 批阅任务队列实体
interface GradingJob {
  jobId: string;
  answerId: ObjectId;
  providers: string[];      // 使用的LLM服务商
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;         // 进度 0-100
  results: GradingResult[];
  startedAt?: Date;
  completedAt?: Date;
  error?: string;
}
🔄 系统工作流
1. 试卷上传与解析流程
text
1. 用户上传PDF/图片试卷
2. 系统解析试卷结构
3. OCR识别题目内容
4. 题目自动分割与编号
5. 人工确认与调整
6. 保存试卷模板
2. 多LLM批阅流程
text
1. 上传学生答卷
2. 创建批阅任务队列
3. 并行发送到多个LLM服务
4. 收集各LLM批阅结果
5. 结果对比与整合
6. 生成最终评分和反馈
7. 实时推送进度
3. 批阅结果对比策略
typescript
// 多LLM结果整合策略
interface GradingStrategy {
  method: 'average' | 'weighted' | 'majority' | 'expert';
  weights?: Record<string, number>; // 各LLM权重
  threshold?: number;               // 置信度阈值
  fallback?: 'human_review';        // 后备方案
}

// 结果对比算法
const compareGradingResults = (
  results: GradingResult[],
  strategy: GradingStrategy
): FinalGrade => {
  // 实现不同的整合策略
};
🛠️ 核心功能模块
1. 试卷管理模块
试卷上传: 支持PDF、图片格式

题目识别: 自动分割和识别题目

模板编辑: 人工调整题目和分值

参考答案: 设置标准答案和评分标准

2. LLM服务管理模块
多服务商支持: 可配置多个LLM API

负载均衡: 智能分配批阅任务

故障转移: 服务失败自动切换

成本控制: API使用统计和限制

3. 批阅引擎模块
队列管理: BullMQ任务队列

并行处理: 多LLM同时批阅

进度跟踪: 实时批阅进度

结果整合: 多结果对比算法

4. 统计分析模块
成绩分析: 分数分布、标准差

题目分析: 各题得分率、难度

LLM对比: 各模型批阅一致性

可视化报表: 图表展示分析结果

5. 用户权限模块
角色管理: 教师、助教、管理员

权限控制: 试卷访问、批阅权限

操作日志: 关键操作记录

🔌 API接口设计
主要端点
text
GET    /api/exams                 获取试卷列表
POST   /api/exams                 上传新试卷
GET    /api/exams/:id             获取试卷详情
POST   /api/exams/:id/answers     上传学生答卷
POST   /api/grading/jobs          创建批阅任务
GET    /api/grading/jobs/:id      获取批阅进度
GET    /api/grading/results       获取批阅结果
GET    /api/statistics/exam/:id   获取统计分析
WebSocket事件
typescript
// 批阅进度更新
socket.on('grading:progress', (data) => {
  console.log(`批阅进度: ${data.progress}%`);
});

// 批阅完成
socket.on('grading:complete', (data) => {
  console.log('批阅完成', data.results);
});

// 错误通知
socket.on('grading:error', (error) => {
  console.error('批阅错误', error);
});
🚀 开发命令
前端开发
bash
cd frontend
npm install
npm run dev          # 开发服务器 (localhost:3000)
npm run build        # 生产构建
npm run preview      # 预览构建结果
npm run lint        # 代码检查
后端开发
bash
cd backend
npm install

# 需要先启动依赖服务
docker-compose up -d redis mongo

npm run start:dev    # 开发模式 (热重载)
npm run start:debug  # 调试模式
npm run build        # 编译TypeScript
npm run start:prod   # 生产模式
npm run test         # 运行测试
Docker开发环境
bash
# 一键启动所有服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
📊 监控与优化
性能监控
API响应时间: 监控接口性能

队列处理速度: 批阅任务处理效率

LLM API延迟: 各服务商响应时间

资源使用: CPU、内存、存储

成本优化
typescript
// LLM调用策略
const llmStrategy = {
  // 根据题目类型选择模型
  choice: 'gpt-3.5-turbo',        // 选择题用便宜模型
  short_answer: 'gpt-4',          // 简答题用中等模型
  essay: 'gpt-4-turbo',           // 作文题用优质模型
  
  // 批量处理优化
  batchSize: 5,                   // 批量处理题目
  
  // 缓存策略
  cacheEnabled: true,
  cacheTTL: 3600,                 // 缓存1小时
};
🔒 安全与隐私
数据安全
试卷加密存储: 敏感试卷内容加密

数据脱敏: 学生信息脱敏处理

访问控制: 严格的权限验证

审计日志: 所有操作记录

API安全
typescript
// 速率限制配置
@Throttle({
  default: {
    limit: 100,     // 每窗口请求数
    ttl: 60,        // 时间窗口(秒)
  },
  upload: {
    limit: 10,
    ttl: 60,
  }
})
🚀 部署方案
Docker Compose 部署
yaml
version: '3.8'
services:
  frontend:
    build: ./frontend
    ports:
      - "3000:80"
    depends_on:
      - backend
  
  backend:
    build: ./backend
    ports:
      - "3001:3001"
    environment:
      - NODE_ENV=production
      - MONGODB_URI=mongodb://mongo:27017/ai_exam_grading
      - REDIS_URL=redis://redis:6379
    depends_on:
      - mongo
      - redis
  
  mongo:
    image: mongo:6
    volumes:
      - mongo_data:/data/db
  
  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data

volumes:
  mongo_data:
  redis_data:
云原生部署 (Kubernetes)
yaml
# 水平自动扩缩容
autoscaling:
  enabled: true
  minReplicas: 2
  maxReplicas: 10
  targetCPUUtilizationPercentage: 70
📈 扩展性设计
插件化架构
typescript
// LLM提供商插件接口
interface LLMProviderPlugin {
  name: string;
  gradeQuestion(question: Question, answer: string): Promise<GradingResult>;
  getCost(): number;  // 计算API成本
  isAvailable(): boolean;
}

// 注册新提供商
gradingService.registerProvider(new OpenAIProvider());
gradingService.registerProvider(new QwenProvider());
规则引擎
typescript
// 可配置的批阅规则
interface GradingRule {
  condition: (question: Question) => boolean;
  action: {
    provider: string;
    model: string;
    promptTemplate: string;
  };
}

// 示例规则：数学计算题使用专门模型
const mathRule: GradingRule = {
  condition: (q) => q.subject === 'math' && q.type === 'calculation',
  action: {
    provider: 'openai',
    model: 'gpt-4-code-interpreter',
    promptTemplate: 'math_calculation_prompt'
  }
};
🎯 项目优势
多LLM支持: 集成主流LLM服务，提高批阅准确性

智能对比: 多模型结果对比，减少单一模型偏差

实时处理: WebSocket实时推送批阅进度

高度可配置: 可定制批阅规则和策略

扩展性强: 插件化架构，易于集成新功能

成本优化: 智能选择模型，平衡成本与质量

完整生态: 从上传到分析的完整工作流

📚 后续扩展方向
语音批阅: 支持口语考试批阅

手写识别: 提升手写体识别准确率

智能组卷: AI生成个性化试卷

学情分析: 基于批阅结果的学生学情分析

移动端支持: 小程序/App支持

多语言支持: 国际化扩展