# 试卷切题流程分析与优化建议

## 1. 当前流程分析 (Current Flow Analysis)

### 流程步骤
1.  **上传 (Upload)**: 用户上传试卷图片或 PDF/Word 文档。
2.  **预处理 (Pre-processing)**: 后端保存文件并返回访问 URL。
3.  **手动切题 (Manual Slicing)**: 
    *   用户在前端使用 CropperJS 手动框选每一道题目。
    *   每框选一个，添加一个 "Slice"。
4.  **批量识别 (Batch Recognition)**:
    *   用户点击 "开始识别"。
    *   前端将所有切片图片打包发送给后端 `/api/exams/recognize-slices`。
    *   后端调用 LLM (Doubao) 进行视觉识别，提取题目内容、类型、分值等。
5.  **结果校对 (Review & Edit)**:
    *   识别结果返回前端，展示在表格中。
    *   用户手动修改识别错误的文本或属性。
6.  **保存 (Save)**: 用户确认无误后保存试卷。

### 存在的问题与瓶颈
*   **手动操作繁琐**: 对于题目较多的试卷，手动框选每一题非常耗时。
*   **识别延迟**: 之前在识别阶段同时请求了 "标准答案" 和 "解题步骤"，大大增加了 LLM 的推理时间和 Token 消耗，导致等待时间过长。
*   **错误修正成本**: 如果 OCR 识别错误，用户只能在最后的表格中修改，缺乏对照原图的便捷交互。

## 2. 优化建议 (Optimization Suggestions)

### A. 流程与性能优化 (已实施/High Priority)
1.  **分离识别与答题 (Decouple Recognition & Answering)**:
    *   **现状**: 识别阶段同时要求 AI 做题。
    *   **优化**: 识别阶段只专注于 "OCR + 结构化提取" (提取题号、内容、选项)。做题 (Solving) 放到后续步骤或按需触发。
    *   **收益**: 显著提升识别速度，减少 Token 消耗，降低超时风险。*(本次已完成修改)*

2.  **统一模型管理 (Unified Model Management)**:
    *   **现状**: 模型名称硬编码在各个 Service 中。
    *   **优化**: 建立 `LLM_CONFIG` 统一管理配置文件，区分 `Recognition` (识别), `Answering` (答题), `Grading` (判卷) 的模型。
    *   **收益**: 方便切换供应商（如从 Doubao 切到 GPT-4o 或 Qwen），便于成本控制。*(本次已完成修改)*

### B. 功能与体验优化 (Future/Medium Priority)
1.  **自动切题/版面分析 (Auto-Slicing)**:
    *   引入版面分析模型 (Layout Analysis) 或简单的 CV 算法（如 OpenCV 轮廓检测），自动在图片上标注出疑似题目的区域。
    *   用户只需点击确认或微调，而非从零开始框选。
    
2.  **交互体验提升**:
    *   **快捷键支持**: 支持 `Enter` 确认切片，`Delete` 删除当前切片，方向键移动选区。
    *   **批量操作**: 允许一次框选多个区域，自动按位置排序生成题号。

3.  **并行处理**:
    *   如果切片数量过多 (>20)，前端或后端可将其分批 (Chunking) 并行请求 LLM，而不是一次性发送超大 Context，提高响应速度。

4.  **实时反馈**:
    *   实现 WebSocket 或 SSE (Server-Sent Events)，识别出一题显示一题，减少用户枯燥等待感。

## 3. 技术落地细节 (Technical Implementation)
*   **配置中心**: `backend/src/config/llm.config.ts` 已建立。
*   **Prompt 优化**: 已移除 `recognizeSlices` 中的 `standardAnswer` 字段请求。
