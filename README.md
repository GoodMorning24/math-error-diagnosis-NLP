# AI 试卷批阅验证系统 (MVP)

本项目旨在验证大语言模型 (LLM) 在高中数学试卷批阅中的准确性与稳定性。

## 核心功能
- **多模型对比**: 支持 OpenAI (GPT-4o) 与通义千问 (Qwen) 等模型。
- **稳定性分析**: 支持对同一题目进行多次重复批阅，计算得分方差。
- **准确性校验**: 对比 AI 评分与人工评分（金标准），计算 MAE。
- **数学公式支持**: 前后端统一使用 LaTeX，前端集成 KaTeX 渲染。
- **多模态支持**: 几何题直接调用多模态模型视觉能力。

## 技术栈
- **后端**: NestJS, MongoDB, Redis (BullMQ), OpenAI SDK
- **前端**: Vue 3, Vite, Pinia, Element Plus, Tailwind CSS, KaTeX
- **包管理**: pnpm

## 快速开始

### 1. 启动基础服务
```bash
docker-compose up -d
```

### 2. 后端配置
```bash
cd backend
cp .env.example .env
# 编辑 .env 填入 API Key
pnpm install
pnpm run start:dev
```

### 3. 前端配置
```bash
cd frontend
pnpm install
pnpm run dev
```

## 验证流程
1. **题目导入**: 通过 Word 或图片导入题目，系统自动提取 LaTeX。
2. **识别审核**: 人工快速标记识别错误的题目，确保实验数据质量。
3. **学生答案导入**: 导入标准化的学生 LaTeX 答案。
4. **发起批阅**: 选择模型、Prompt 版本及运行次数。
5. **结果分析**: 在仪表盘查看准确率与稳定性指标。
