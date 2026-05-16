# 前端图像处理统一重构方案 (Unified Image Processing Refactor)

## 1. 核心目标
构建一套统一的图像处理基础设施，解决目前答题卡模板、试卷切题、答卷识别、错题本四个场景中代码分散、交互不一致的问题。实现 **"一套组件，适配两种核心模式"**：
*   **模式 A (自由模式/AI辅助)**：无模板，依赖 AI 布局分析或手动框选（适用：随堂测验、错题本、整卷录入）。
*   **模式 B (模板模式)**：基于定位点和预设区域自动处理（适用：统测、标准答题卡）。

## 2. 架构设计

### 2.1 目录结构调整
建议在 `frontend/src` 下新建 `modules/image-kit` 或 `components/smart-board` 聚合所有相关逻辑。

```
frontend/src/
├── components/
│   └── smart-board/          # [新] 核心图像交互组件库
│       ├── SmartBoard.vue    # 统一画布容器 (处理缩放、拖拽、背景图)
│       ├── RegionLayer.vue   # 区域绘制层 (SVG/Canvas 实现 ROI 渲染与交互)
│       ├── AnchorLayer.vue   # 定位点层 (专门处理答题卡定位点)
│       └── ToolsBar.vue      # 工具栏 (切换 框选/移动/AI识别 等模式)
├── services/
│   └── image-processor/      # [新] 图像处理服务
│       ├── core.ts           # 坐标转换、切片核心逻辑
│       ├── ai-layout.ts      # 对接后端版面分析 API
│       ├── template-matcher.ts # 答题卡定位点匹配逻辑 (OpenCV.js 或 简单几何匹配)
│       └── types.ts          # 统一类型定义
```

### 2.2 核心数据模型 (Types)

统一系统中所有的 "区域" 概念，不再区分 `CropData`、`Rect` 等。

```typescript
// 归一化坐标系统 (0-1)，独立于画布尺寸
export interface INormalizedRect {
  x: number; // 0-1
  y: number; // 0-1
  w: number; // 0-1
  h: number; // 0-1
}

export interface IRegion extends INormalizedRect {
  id: string;
  type: 'question_stem' | 'student_answer' | 'anchor' | 'qrcode';
  label?: string;   // 例如 "第1题", "填空题区域"
  meta?: any;       // 关联的题号、分值等元数据
  isLocked?: boolean; // 是否允许用户手动调整
}

export interface IImageContext {
  imageUrl: string;
  width: number;  // 原始像素宽
  height: number; // 原始像素高
  regions: IRegion[];
  anchors?: INormalizedRect[]; // 答题卡定位点
}
```

## 3. 功能模块详细设计

### 3.1 核心组件：SmartBoard
**职责**：负责图像的展示和交互，不包含业务逻辑。
*   **Props**: `imageSrc`, `initialRegions`, `mode` ('edit' | 'view' | 'template_config').
*   **Events**: `onRegionChange`, `onRegionSelect`, `onAnchorDetect`.
*   **技术选型**：
    *   底层：继续优化现有的 SVG Overlay 方案 (轻量，易于 CSS 样式化)。
    *   交互：封装 `useDraggable`, `useResizable` hooks，统一手势操作。

### 3.2 业务流程适配

#### 场景 1：答题卡模板维护 (Template Maintenance)
*   **模式**：模式 B (配置态)。
*   **流程**：
    1.  上传空白答题卡。
    2.  `SmartBoard` 开启 `template_config` 模式。
    3.  用户框选定位点 (Anchors) 和 答题区 (Regions)。
    4.  保存为 JSON 模板。

#### 场景 2：图片创建试卷 (Exam Creation from Image)
*   **模式**：模式 A (AI 辅助)。
*   **流程**：
    1.  上传试卷图片。
    2.  调用 `ImageProcessor.analyzeLayout(image)` (后端 AI)。
    3.  后端返回推测的 regions。
    4.  `SmartBoard` 渲染 regions。
    5.  用户微调 (合并/拆分/调整边界)。
    6.  确认后，前端根据 regions 生成切片上传。

#### 场景 3：答卷识别上传 (Grading / Answer Sheet)
*   **模式**：模式 B (运行态)。
*   **流程**：
    1.  上传学生答卷。
    2.  **前端预处理**：`ImageProcessor.alignTemplate(image, template)`。
        *   简单方案：基于定位点进行透视变换 (Perspective Transform) 或 简单的位移缩放校正。
        *   如果前端难实现，可回退到仅上传原图，由后端完成对齐。
    3.  根据 Template 坐标切分图片。
    4.  上传切片到对应题号的 S3 路径。

#### 场景 4：错题本 (Mistake Book)
*   **模式**：模式 A (手动模式)。
*   **流程**：
    1.  拍照上传。
    2.  `SmartBoard` 开启 `draw` 模式。
    3.  用户手动框选错题区域。
    4.  生成切片并保存。

## 4. 迁移路径 (Migration Path)

1.  **第一阶段 (基础建设)**：
    *   建立 `frontend/src/shared/types/image-schema.ts`。
    *   提取 `frontend/src/utils/image-slicer.ts` 为 `ImageKit` 类。
    *   开发 `SmartBoard` 原型，替换 `MistakeCard.vue` 中的简单图片展示。

2.  **第二阶段 (模板统一)**：
    *   重构 `AnswerSheetTemplate.vue`，使用 `SmartBoard` 替换原有的 SVG 逻辑。
    *   确保生成的模板数据符合新 Schema。

3.  **第三阶段 (业务接入)**：
    *   接入 `ImageQuestionCreate.vue` (AI 试卷切分)。
    *   接入 `StudentAnswerUpload.vue` (答题卡切分)。

4.  **第四阶段 (清理)**：
    *   移除旧的 CropperJS 依赖 (如果 `SmartBoard` 已完全覆盖)。
    *   删除重复的坐标转换代码。

## 5. 待确认问题
*   **前端对齐能力**：是否需要在前端引入 `opencv.js` 进行答题卡透视校正？还是仅做简单的缩放对齐，依赖后端做精细对齐？
    *   *建议*：初期依赖后端对齐，前端仅做展示和简单切分。
