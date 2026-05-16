# Exam Review Module

## 功能概述
试卷点评模块,支持教师上传试卷图片、跨页切题、AI 识别为 Markdown,并基于双模型分析生成试卷点评报告。

## API 接口

### 基础 CRUD
- `POST /api/exam-review` - 创建试卷点评
- `GET /api/exam-review` - 获取所有试卷点评
- `GET /api/exam-review/:id` - 获取单个试卷点评
- `PUT /api/exam-review/:id` - 更新试卷点评
- `DELETE /api/exam-review/:id` - 删除试卷点评

### 图片管理
- `POST /api/exam-review/:id/images` - 上传图片
- `DELETE /api/exam-review/:id/images/:imageId` - 删除图片
- `PUT /api/exam-review/:id/images/reorder` - 图片重排

### 切片管理
- `POST /api/exam-review/:id/slices` - 保存切片

### 识别与分析
- `POST /api/exam-review/:id/recognize` - AI 识别为 Markdown
- `PUT /api/exam-review/:id/markdown` - 更新 Markdown 内容
- `POST /api/exam-review/:id/analyze` - 生成双模型分析
- `GET /api/exam-review/:id/analysis` - 获取分析结果
- `POST /api/exam-review/:id/analyze/regenerate` - 重新生成分析

## 数据模型

见 `schemas/` 目录下的 Schema 定义。

## 依赖

- `LLMService` - LLM 调用服务
- `AnalysisMergeService` - 双模型合并服务
- `ImageKit` - 图片处理工具
