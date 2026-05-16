<template>
  <div class="p-6 h-screen flex flex-col">
    <!-- Header -->
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-4">
        <el-button @click="goBack" circle>
          <el-icon><ArrowLeft /></el-icon>
        </el-button>
        <h1 class="text-2xl font-bold">图片创建题目</h1>
      </div>
      <div class="flex items-center gap-3">
        <el-input
          v-model="examName"
          placeholder="试卷名称"
          style="width: 300px"
        />
        <el-select v-model="examSubject" placeholder="科目" style="width: 120px">
          <el-option label="语文" value="语文" />
          <el-option label="数学" value="数学" />
          <el-option label="英语" value="英语" />
          <el-option label="物理" value="物理" />
          <el-option label="化学" value="化学" />
          <el-option label="生物" value="生物" />
          <el-option label="历史" value="历史" />
          <el-option label="地理" value="地理" />
          <el-option label="政治" value="政治" />
        </el-select>
        <el-select v-model="examGrade" placeholder="年级" style="width: 120px">
          <el-option label="高一" value="高一" />
          <el-option label="高二" value="高二" />
          <el-option label="高三" value="高三" />
        </el-select>
        <el-date-picker
          v-model="examDate"
          type="date"
          placeholder="考试日期"
          format="YYYY-MM-DD"
          value-format="YYYY-MM-DD"
          style="width: 150px"
          clearable
        />
        <el-button type="primary" @click="saveExam" :loading="saving">
          保存试卷
        </el-button>
      </div>
    </div>

    <!-- Main Content Area -->
    <div class="flex-1 flex gap-4 min-h-0">
      <!-- Left: Image Upload & Preview -->
      <div class="w-1/2 bg-white rounded-lg shadow p-4 overflow-y-auto">
        <h2 class="text-lg font-semibold mb-4">1. 上传图片</h2>

        <!-- Upload Area -->
        <el-upload
          class="upload-demo w-full"
          drag
          action="#"
          :auto-upload="false"
          :on-change="handleManualFileChange"
          :file-list="[]"
          multiple
          accept="image/*"
        >
          <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
          <div class="el-upload__text">
            拖拽图片到此处，或<em>点击上传</em><br>
            <span class="text-sm text-gray-400">支持多张图片</span>
          </div>
        </el-upload>

        <!-- Image List Preview -->
        <div v-if="manualModeImages.length > 0" class="mt-4 p-4 bg-gray-50 rounded-lg">
          <div class="flex items-center justify-between mb-2">
            <h3 class="font-semibold">已上传图片 ({{ manualModeImages.length }} 张)</h3>
            <el-button size="small" type="danger" @click="clearManualImages">清空</el-button>
          </div>
          <div class="grid grid-cols-4 gap-3">
            <div
              v-for="(img, index) in manualModeImages"
              :key="img.id"
              class="relative group cursor-pointer"
              :class="{ 'ring-2 ring-blue-500': index === currentManualImageIndex }"
              @click="switchManualImage(index)"
            >
              <img :src="img.url" class="w-full h-20 object-cover rounded border" />
              <div class="absolute top-1 left-1 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded">
                {{ index + 1 }}
              </div>
              <el-button
                size="small"
                type="danger"
                circle
                class="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                @click.stop="removeManualImage(index)"
              >
                <el-icon><Close /></el-icon>
              </el-button>
            </div>
          </div>
        </div>

        <!-- Image Preview -->
        <div v-if="currentImage" class="mt-4">
          <div class="flex items-center justify-between mb-2">
            <h3 class="font-semibold">当前图片</h3>
            <el-button size="small" @click="clearImage">清除</el-button>
          </div>
          <el-image
            :src="currentImage"
            fit="contain"
            class="w-full rounded border cursor-pointer hover:shadow-md transition-shadow"
            @click="currentImage && openRegionEditorDialog('editable', currentImage)"
          />
        </div>

        <!-- Slicing Instructions -->
        <div class="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
          <h3 class="font-semibold text-blue-800 mb-3">
            <el-icon class="mr-1"><InfoFilled /></el-icon>
            使用说明
          </h3>

          <el-tabs v-model="instructionTab" type="border-card" class="instruction-tabs">
            <!-- 基础模式 -->
            <el-tab-pane label="基础切题" name="basic">
              <ol class="text-sm text-blue-700 space-y-1 list-decimal list-inside">
                <li>上传试卷图片（支持多张）</li>
                <li>选择"单页切题"模式</li>
                <li>点击"开始切题"进入裁剪模式</li>
                <li>拖动选框框选每个题目区域</li>
                <li>点击右侧"确认切片"按钮</li>
                <li>点击"开始识别"让 AI 自动识别题目内容</li>
                <li>确认无误后点击"保存试卷"</li>
              </ol>
            </el-tab-pane>

            <!-- 跨页模式 -->
            <el-tab-pane label="跨页切题" name="crosspage">
              <div class="text-sm text-blue-700 space-y-3">
                <!-- 功能说明 -->
                <div class="bg-blue-100 p-2 rounded">
                  <p class="font-semibold mb-1">📌 适用场景</p>
                  <p>当一道题目跨越连续两页时使用（如大题排版至下页）</p>
                </div>

                <!-- 操作步骤 -->
                <div>
                  <p class="font-semibold mb-2">🔧 操作步骤</p>
                  <ol class="space-y-2 list-decimal list-inside">
                    <li>
                      <span class="font-medium">上传图片：</span>
                      至少上传 2 张连续页面图片
                    </li>
                    <li>
                      <span class="font-medium">选择双页模式：</span>
                      点击"双页切题"按钮，选择起始页码
                    </li>
                    <li>
                      <span class="font-medium">第一页框选：</span>
                      在起始页框选题目<b>上半部分</b>
                    </li>
                    <li>
                      <span class="font-medium">第二页框选（宽度已锁定）：</span>
                      <ul class="ml-6 mt-1 list-disc text-xs">
                        <li>系统自动切换到下一页</li>
                        <li>显示蓝色虚线框：宽度已锁定</li>
                        <li>只能调整垂直位置和高度（Y/H）</li>
                        <li>宽度（X/W）自动继承第一页，确保合并对齐</li>
                      </ul>
                    </li>
                    <li>
                      <span class="font-medium">自动合并：</span>
                      系统自动生成跨页切片并添加到题目列表
                    </li>
                  </ol>
                </div>

                <!-- 技术说明 -->
                <div class="bg-amber-50 p-2 rounded border border-amber-200">
                  <p class="font-semibold mb-1 text-amber-800">⚙️ 技术说明（管理员）</p>
                  <ul class="text-xs text-amber-700 space-y-1">
                    <li><b>宽度锁定机制：</b>第二页的 X/W 坐标强制继承第一页，避免合并后内容错位</li>
                    <li><b>合并算法：</b>创建合并画布，宽度取两区域最大值，两图垂直拼接并居中对齐</li>
                    <li><b>识别优化：</b>宽度一致性提高 AI OCR 识别准确率，减少内容分割错误</li>
                    <li><b>调试日志：</b>控制台会输出宽度差异警告（diff > 0.001 时）</li>
                  </ul>
                </div>

                <!-- 常见问题 -->
                <div class="bg-gray-50 p-2 rounded border border-gray-200">
                  <p class="font-semibold mb-1">❓ 常见问题</p>
                  <ul class="text-xs space-y-1">
                    <li><b>Q: 为什么第二页不能调整宽度？</b><br>A: 为确保两页内容合并后对齐，宽度自动继承第一页。如需调整，请重新在第一页框选。</li>
                    <li><b>Q: 跨页切片可以后续编辑吗？</b><br>A: 可以。点击题目卡片后的编辑按钮，可调整题目内容、类型等属性。</li>
                    <li><b>Q: 支持跨越超过 2 页的题目吗？</b><br>A: 当前版本仅支持相邻 2 页（MVP）。如需支持更多页，请提交功能需求。</li>
                  </ul>
                </div>
              </div>
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>

      <!-- Right: Slicing & Recognition -->
      <div class="w-1/2 flex flex-col gap-4">
        <!-- Step 2: Start Slicing -->
        <div class="bg-white rounded-lg shadow p-4">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-lg font-semibold">2. 图片切题</h2>
              <p class="text-sm text-gray-500">上传图片后，点击下方按钮开始裁剪题目</p>
            </div>
            <div class="flex items-center gap-2">
              <!-- 切题模式切换 -->
              <el-button-group v-if="manualModeImages.length >= 2">
                <el-button
                  :type="sliceMode === 'single' ? 'primary' : 'default'"
                  size="small"
                  @click="sliceMode = 'single'"
                >
                  单页切题
                </el-button>
                <el-button
                  :type="sliceMode === 'double' ? 'primary' : 'default'"
                  size="small"
                  @click="startDoublePageMode"
                >
                  双页切题
                </el-button>
              </el-button-group>
              <el-button
                type="primary"
                :disabled="!currentImage"
                @click="openSlicingDialog"
              >
                <el-icon class="mr-1"><Crop /></el-icon>
                {{ sliceMode === 'double' ? '开始跨页切题' : '开始切题' }}
              </el-button>
            </div>
          </div>

          <!-- 双页模式选择器 -->
          <div v-if="sliceMode === 'double'" class="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <el-icon class="text-blue-600"><InfoFilled /></el-icon>
                <span class="text-sm text-blue-800">选择相邻两页进行跨页切题：</span>
              </div>
              <div class="flex items-center gap-2">
                <el-select
                  v-model="doublePageIndex"
                  placeholder="选择起始页"
                  size="small"
                  style="width: 150px"
                  :disabled="doublePageStep > 0"
                >
                  <el-option
                    v-for="(img, index) in manualModeImages.slice(0, -1)"
                    :key="index"
                    :label="`第 ${index + 1}-${index + 2} 页`"
                    :value="index"
                  />
                </el-select>
                <el-button
                  v-if="doublePageStep === 0"
                  type="primary"
                  size="small"
                  @click="startDoublePageSelection"
                  :disabled="doublePageIndex === null"
                >
                  开始框选
                </el-button>
                <el-button
                  v-else
                  type="danger"
                  size="small"
                  @click="cancelDoublePageSelection"
                >
                  取消跨页
                </el-button>
              </div>
            </div>
            <!-- 框选进度提示 -->
            <div v-if="doublePageStep > 0" class="mt-2 flex items-center gap-2">
              <el-steps :active="doublePageStep" finish-status="success" simple>
                <el-step title="第一页框选" />
                <el-step title="第二页框选（宽度锁定）" />
              </el-steps>
              <span class="text-sm text-gray-600 ml-2">
                (当前在第 {{ doublePageStep === 1 ? doublePageIndex + 1 : doublePageIndex + 2 }} 页)
              </span>
            </div>
          </div>

          <!-- Slices Preview -->
          <div v-if="allManualSlices.length > 0" class="mt-4">
            <div class="flex items-center justify-between mb-2">
              <div class="flex items-center gap-2">
                <span class="text-sm font-medium">已切片 ({{ allManualSlices.length }})</span>
                <span v-if="recognizing" class="text-xs text-gray-500">
                  {{ recognitionProgress.current }}/{{ recognitionProgress.total }}
                </span>
                <el-button
                  v-if="allManualSlices.length > 0 && !recognizing"
                  size="small"
                  type="danger"
                  plain
                  @click="clearAllSlices"
                >
                  <el-icon class="mr-1"><Delete /></el-icon>
                  清除切片
                </el-button>
              </div>
              <el-button
                size="small"
                type="success"
                @click="recognizeSlices"
                :loading="recognizing"
                :disabled="allManualSlices.length === 0"
              >
                <el-icon class="mr-1"><View /></el-icon>
                开始识别
              </el-button>
            </div>
            <div class="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto">
              <div
                v-for="(slice, index) in allManualSlices"
                :key="index"
                class="relative group"
                :class="{
                  'pointer-events-none': recognizing && isSliceRecognizing(index),
                  'opacity-50': isMainSliceBeingDragged(index)
                }"
                :draggable="!recognizing && isCurrentImageSlice(slice)"
                @dragstart="handleMainSliceDragStart(index)"
                @dragover="handleMainSliceDragOver($event, index)"
                @dragend="handleMainSliceDragEnd"
              >
                <el-image
                  :src="slice.url"
                  fit="cover"
                  class="w-full h-20 rounded border cursor-pointer hover:shadow-md transition-shadow"
                  :class="{
                    'opacity-50': recognizing && isSliceRecognizing(index),
                    'ring-2 ring-green-500': recognizing && isSliceRecognized(index),
                  }"
                  :preview-src-list="allManualSlices.map((s) => s.url)"
                  :initial-index="index"
                  :preview-teleported="true"
                  :z-index="9999"
                />
                <div class="absolute top-1 left-1 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded">
                  {{ index + 1 }}
                </div>
                <div class="absolute top-1 right-1 bg-blue-500/80 text-white text-[10px] px-1 py-0.5 rounded">
                  第{{ slice.imageIndex + 1 }}页
                </div>
                <!-- Recognizing indicator -->
                <div
                  v-if="recognizing && isSliceRecognizing(index)"
                  class="absolute inset-0 bg-blue-500/30 flex items-center justify-center rounded"
                >
                  <el-icon class="text-white text-2xl animate-spin"><Loading /></el-icon>
                </div>
                <!-- Success indicator -->
                <div
                  v-if="recognizing && isSliceRecognized(index) && !isSliceRecognizing(index)"
                  class="absolute bottom-1 right-1 bg-green-500 text-white rounded-full w-5 h-5 flex items-center justify-center z-10"
                >
                  <el-icon class="text-xs"><Check /></el-icon>
                </div>
                <el-button
                  v-if="!recognizing"
                  size="small"
                  type="danger"
                  circle
                  class="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  @click.stop="removeSlice(index)"
                >
                  <el-icon><Close /></el-icon>
                </el-button>
              </div>
            </div>
          </div>
        </div>



        <!-- Step 3: Recognized Questions - Integrated Editor -->
        <div class="flex-1 bg-white rounded-lg shadow p-4 flex flex-col min-h-0">
          <div class="flex items-center justify-between mb-4 shrink-0">
            <div class="flex items-center gap-3">
              <h2 class="text-lg font-semibold">3. 快捷预览 ({{ questions.length }}题)</h2>
              <el-button
                v-if="questions.length > 0"
                size="small"
                type="danger"
                plain
                @click="clearAllQuestions"
              >
                <el-icon class="mr-1"><Delete /></el-icon>
                清空题目
              </el-button>
            </div>
          </div>

          <!-- Questions Preview - Full Display -->
          <div v-if="questions.length > 0" class="flex-1 overflow-y-auto">
            <div
              v-for="(q, index) in questions"
              :key="q.id || q.number || index"
              class="question-item mb-4 pb-4 border-b border-gray-100 last:border-0"
              :class="[
                { 'opacity-50': q.isPlaceholder || q.isRecognizing },
                { 'bg-red-50 border-l-4 border-l-red-500': q.recognitionFailed }
              ]"
              :draggable="true"
              @dragstart="handleQuestionDragStart(index)"
              @dragover="handleQuestionDragOver($event, index)"
              @dragend="handleQuestionDragEnd"
              @drop="handleQuestionDrop"
            >
              <div class="flex items-start gap-4">
                <!-- Drag Handle -->
                <div class="flex-shrink-0 pt-2 cursor-move">
                  <el-icon class="text-gray-400 text-xl"><Rank /></el-icon>
                </div>

                <div class="flex-1 min-w-0">
                  <!-- Question Header: Number, Type, Score, Actions -->
                  <div class="flex items-center mb-3 flex-wrap gap-2">
                    <span class="inline-block bg-indigo-600 text-white font-semibold rounded px-2 py-0.5 text-xs shadow-sm">
                      {{ q.number || index + 1 }}
                    </span>
                    <span class="text-xs font-semibold text-indigo-500 uppercase tracking-wide bg-indigo-50 px-2 py-0.5 rounded">
                      {{ getTypeLabel(q.type) }}
                    </span>
                    <span class="text-sm text-gray-600 bg-gray-50 px-2 py-0.5 rounded">
                      {{ q.maxScore || 0 }}分
                    </span>

                    <!-- Recognition Status -->
                    <el-tag v-if="q.isRecognizing" size="small" type="warning" effect="dark" class="whitespace-nowrap">
                      <el-icon class="mr-1 is-loading"><Loading /></el-icon>识别中
                    </el-tag>
                    <el-tag v-else-if="q.recognitionFailed" size="small" type="danger" effect="dark" class="whitespace-nowrap">
                      识别失败
                    </el-tag>
                    <el-tag v-else-if="q.isPlaceholder" size="small" type="info" class="whitespace-nowrap">
                      待识别
                    </el-tag>

                    <!-- Failure alert message -->
                    <div v-if="q.recognitionFailed" class="flex items-center gap-1 ml-auto">
                      <el-icon class="text-red-500 text-base"><WarningFilled /></el-icon>
                      <span class="text-xs text-red-600 font-medium">请点击重新识别</span>
                    </div>

                    <div class="flex items-center gap-1">
                      <!-- Re-recognize button (always visible) -->
                      <el-button
                        size="small"
                        :type="q.recognitionFailed ? 'warning' : 'default'"
                        plain
                        @click.stop="reRecognizeQuestion(index)"
                        :loading="q.isRecognizing"
                        :disabled="recognizing && !q.isRecognizing"
                      >
                        <el-icon class="mr-1"><Refresh /></el-icon>
                        {{ q.isRecognizing ? '识别中' : '重试识别' }}
                      </el-button>
                      <el-button
                        size="small"
                        type="primary"
                        link
                        @click.stop="editQuestion(index)"
                      >
                        <el-icon><Edit /></el-icon>
                      </el-button>
                      <el-button
                        size="small"
                        type="danger"
                        link
                        @click.stop="removeQuestion(index)"
                      >
                        <el-icon><Close /></el-icon>
                      </el-button>
                    </div>
                  </div>

                  <!-- Question Image - Full Width Display -->
                  <div v-if="q.imageUrl" class="mb-4">
                    <div
                      class="text-[10px] font-semibold text-gray-400 uppercase mb-1.5 flex items-center tracking-tight"
                    >
                      <el-icon class="mr-0.5 text-xs"><Picture /></el-icon> 题目图片
                      <span v-if="q.sliceImageIndex !== undefined" class="ml-2 text-gray-400">
                        (第 {{ q.sliceImageIndex + 1 }} 页)
                      </span>
                    </div>
                    <el-image
                      :src="q.imageUrl"
                      class="max-w-full rounded border border-gray-200 cursor-zoom-in hover:shadow-md transition-all max-h-[300px]"
                      fit="contain"
                      :preview-src-list="[q.imageUrl]"
                      :preview-teleported="true"
                      :z-index="9999"
                    />
                  </div>

                  <!-- Question Content -->
                  <div
                    v-if="q.content"
                    class="question-content text-sm text-gray-800 leading-relaxed mb-3"
                  >
                    <MathRenderer :formula="q.content" />
                  </div>

                  <!-- Options Display -->
                  <div v-if="q.options && q.options.length > 0" class="space-y-1.5">
                    <div
                      v-for="(option, optIdx) in q.options"
                      :key="optIdx"
                      class="flex items-start gap-2 text-sm text-gray-700"
                    >
                      <span class="flex-shrink-0 font-semibold text-gray-500 min-w-[20px]">
                        {{ ['A', 'B', 'C', 'D', 'E', 'F'][optIdx] }}.
                      </span>
                      <span class="flex-1 break-words">{{ option }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Empty State -->
          <div v-else class="flex-1 flex items-center justify-center text-gray-400 min-h-0">
            <div class="text-center">
              <el-icon class="text-5xl mb-3"><Document /></el-icon>
              <p>暂无识别结果</p>
              <p class="text-sm">上传图片并切题后，点击"开始识别"</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Slicing Dialog (Fullscreen) -->
    <el-dialog
      v-model="slicingDialogVisible"
      title="图片切题"
      fullscreen
      destroy-on-close
    >
      <div class="flex h-[calc(100vh-100px)]">
        <!-- Main Board Area -->
        <div class="flex-1 bg-gray-200 relative overflow-hidden">
          <!-- Floating Toolbar -->
          <div
            class="absolute top-6 left-1/2 -translate-x-1/2 z-10 bg-white/90 backdrop-blur shadow-lg rounded-full px-6 py-2 flex items-center space-x-4 border border-gray-200"
          >
            <el-button-group>
              <el-tooltip content="适应宽度" placement="top">
                <el-button circle @click="boardRef?.fitToWidth()">
                  <el-icon><FullScreen /></el-icon>
                </el-button>
              </el-tooltip>
              <el-tooltip content="适应高度" placement="top">
                <el-button circle @click="boardRef?.fitToHeight()">
                  <el-icon><FullScreen /></el-icon>
                </el-button>
              </el-tooltip>
              <el-button circle @click="boardRef?.zoomOut()">
                <el-icon><ZoomOut /></el-icon>
              </el-button>
              <el-button circle @click="boardRef?.zoomIn()">
                <el-icon><ZoomIn /></el-icon>
              </el-button>
            </el-button-group>
            
            <div class="w-px h-6 bg-gray-300 mx-2"></div>
            
            <el-radio-group v-model="boardMode" size="small">
              <el-radio-button value="draw">框选模式</el-radio-button>
              <el-radio-button value="edit">调整模式</el-radio-button>
            </el-radio-group>

            <div class="w-px h-6 bg-gray-300 mx-2"></div>

            <el-button type="primary" size="small" round @click="autoDetectLayout" :loading="cutting">
              AI 自动布局
            </el-button>
          </div>

          <SmartBoard
            ref="boardRef"
            :image-src="currentImage"
            :regions="tempRegions"
            :active-id="activeRegionId"
            :mode="boardMode"
            :width-lock="widthLockConfig"
            :extension-mode="smartBoardExtensionMode"
            @add="handleRegionAdd"
            @select="activeRegionId = $event"
            @remove="handleRegionRemove"
            @change="handleRegionChange"
            @extension:start="handleSmartBoardExtensionStart"
            @extension:confirm="handleSmartBoardExtensionConfirm"
          />
        </div>

        <!-- Sidebar -->
        <div class="w-80 bg-white border-l p-4 flex flex-col">
          <div class="mb-4">
            <el-button
              type="success"
              class="w-full"
              :disabled="tempRegions.length === 0"
              @click="confirmSlices"
            >
              确认切片 ({{ tempRegions.length }})
            </el-button>
          </div>

          <!-- Cross-page merged preview -->
          <div v-if="sliceMode === 'double' && doublePageStep === 2 && mergedPreviewUrl" class="mb-4 p-3 bg-orange-50 rounded-lg border border-orange-200">
            <div class="flex items-center justify-between mb-2">
              <span class="text-sm font-semibold text-orange-800">
                <el-icon class="mr-1"><View /></el-icon>
                合并预览
              </span>
              <el-tag size="small" type="warning">实时</el-tag>
            </div>
            <div class="relative rounded border border-orange-300 overflow-hidden bg-white cursor-pointer hover:shadow-md transition-shadow" @click="mergedPreviewDialogVisible = true">
              <el-image
                v-if="!isGeneratingPreview"
                :src="mergedPreviewUrl"
                fit="contain"
                class="w-full"
                style="max-height: 200px;"
              />
              <div v-else class="flex items-center justify-center py-8">
                <el-icon class="text-orange-500 text-2xl animate-spin"><Loading /></el-icon>
              </div>
              <div class="absolute inset-0 flex items-center justify-center bg-black/0 hover:bg-black/10 transition-colors">
                <el-icon v-if="!isGeneratingPreview" class="text-white text-3xl opacity-0 hover:opacity-100 transition-opacity drop-shadow-lg"><ZoomIn /></el-icon>
              </div>
            </div>
            <p class="text-xs text-orange-600 mt-2">点击图片查看大图 • 调整第二页区域可实时预览合并效果</p>
          </div>

          <!-- Extension mode preview panel -->
          <div v-if="smartBoardExtensionMode.isActive && extensionPreviewUrl" class="mb-4 p-3 bg-green-50 rounded-lg border border-green-200">
            <div class="flex items-center justify-between mb-2">
              <span class="text-sm font-semibold text-green-800">
                <el-icon class="mr-1"><View /></el-icon>
                跨栏合并预览
              </span>
              <div class="flex items-center gap-2">
                <el-button size="small" type="danger" link @click="handleSmartBoardExtensionCancel">
                  <el-icon><Close /></el-icon>
                </el-button>
              </div>
            </div>
            <div class="relative rounded border border-green-300 overflow-hidden bg-white cursor-pointer hover:shadow-md transition-shadow" @click="extensionPreviewDialogVisible = true">
              <el-image
                :src="extensionPreviewUrl"
                fit="contain"
                class="w-full"
                style="max-height: 200px;"
              />
              <div class="absolute inset-0 flex items-center justify-center bg-black/0 hover:bg-black/10 transition-colors">
                <el-icon class="text-white text-3xl opacity-0 hover:opacity-100 transition-opacity drop-shadow-lg"><ZoomIn /></el-icon>
              </div>
            </div>
            <p class="text-xs text-green-600 mt-2">点击图片查看大图 • 调整扩展区域可实时预览合并效果</p>
            <div class="mt-2 flex gap-2">
              <el-button size="small" type="success" class="flex-1" @click="handleSmartBoardExtensionConfirm">
                <el-icon class="mr-1"><Check /></el-icon>
                确认合并
              </el-button>
              <el-button size="small" @click="handleSmartBoardExtensionCancel">
                取消
              </el-button>
            </div>
          </div>

          <!-- Pending merged slices preview -->
          <div v-if="pendingMergedSlices.length > 0" class="mb-4 p-3 bg-purple-50 rounded-lg border border-purple-200">
            <div class="flex items-center justify-between mb-2">
              <span class="text-sm font-semibold text-purple-800">
                <el-icon class="mr-1"><Rank /></el-icon>
                待确认合并切片 ({{ pendingMergedSlices.length }})
              </span>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div
                v-for="(slice, idx) in pendingMergedSlices"
                :key="slice.id"
                class="relative rounded border border-purple-300 overflow-hidden bg-white cursor-move transition-opacity"
                :class="{ 'opacity-50': isPendingSliceBeingDragged(idx) }"
                draggable="true"
                @dragstart="handlePendingSliceDragStart(idx)"
                @dragover="handlePendingSliceDragOver($event, idx)"
                @dragend="handlePendingSliceDragEnd"
              >
                <el-image
                  :src="slice.url"
                  fit="cover"
                  class="w-full h-20"
                />
                <div class="absolute top-1 left-1 bg-purple-500/80 text-white text-[10px] px-1 py-0.5 rounded">
                  {{ idx + 1 }}
                </div>
                <!-- Drag indicator icon -->
                <div class="absolute top-1 right-1 bg-purple-500/60 text-white rounded-full w-5 h-5 flex items-center justify-center">
                  <el-icon :size="10"><Rank /></el-icon>
                </div>
              </div>
            </div>
            <p class="text-xs text-purple-600 mt-2">可拖拽排序 • 点击"确认切片"后添加到页面列表</p>
          </div>

          <div class="flex-1 overflow-y-auto space-y-3">
            <div
              v-for="(region, index) in tempRegions"
              :key="region.id"
              class="border p-2 rounded relative group hover:border-primary transition-colors cursor-pointer"
              :class="[
                { 'border-primary bg-primary/5': activeRegionId === region.id },
                { 'opacity-50 scale-95': draggingSliceIndex === index }
              ]"
              :draggable="true"
              @click="activeRegionId = region.id"
              @dragstart="handleSliceDragStart(index)"
              @dragover="handleSliceDragOver($event, index)"
              @dragend="handleSliceDragEnd"
            >
              <div class="flex justify-between items-center mb-1">
                <div class="flex items-center gap-2">
                  <el-icon class="text-gray-400 cursor-move"><Rank /></el-icon>
                  <span class="text-xs font-bold text-gray-500">题目 {{ index + 1 }}</span>
                </div>
                <el-button
                  size="small"
                  type="danger"
                  link
                  @click.stop="handleRegionRemove(region.id)"
                >
                  <el-icon><Close /></el-icon>
                </el-button>
              </div>
              <div class="text-[10px] text-gray-400">
                区域: {{ (region.w * 100).toFixed(0) }}% x {{ (region.h * 100).toFixed(0) }}%
              </div>
            </div>
          </div>
        </div>
      </div>
    </el-dialog>


    <!-- Edit Question Dialog -->
    <el-dialog v-model="editDialogVisible" title="编辑题目" width="600px">
      <el-form v-if="editingQuestion" :model="editingQuestion" label-width="100px">
        <el-form-item label="题号">
          <el-input-number v-model="editingQuestion.number" :controls="false" />
        </el-form-item>
        <el-form-item label="题目类型">
          <el-select v-model="editingQuestion.type" placeholder="请选择题目类型" style="width: 100%">
            <el-option label="单选题" value="choice" />
            <el-option label="多选题" value="multiple_choice" />
            <el-option label="填空题" value="fill" />
            <el-option label="解答题" value="essay" />
            <el-option label="计算题" value="calculation" />
          </el-select>
        </el-form-item>
        <el-form-item label="分值">
          <el-input-number v-model="editingQuestion.maxScore" :min="0" />
        </el-form-item>
        <el-form-item label="题目内容">
          <el-input v-model="editingQuestion.content" type="textarea" :rows="4" />
        </el-form-item>
        <el-form-item label="标准答案">
          <el-input v-model="editingQuestion.standardAnswer" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="editingQuestion.remark" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveQuestionEdit">确定</el-button>
      </template>
    </el-dialog>

    <!-- Batch Type Editor Dialog -->
    <el-dialog
      v-model="batchTypeEditorVisible"
      title="批量修改题目类型"
      width="90%"
      fullscreen
      destroy-on-close
    >
      <QuestionTypeBatchEditor
        :questions="questions"
        @update:type="handleBatchTypeChange"
      />
    </el-dialog>

    <!-- Unified Region Editor Dialog -->
    <QuestionRegionEditorDialog
      v-model="regionEditorDialogVisible"
      :mode="regionEditorMode"
      :image-url="regionEditorImageUrl"
      :images="editorImages"
      :current-image-index="editorImageIndex"
      :regions="editableRegions"
      :selected-ids="selectedRegionIds"
      :show-labels="true"
      @update:regions="handleRegionsUpdateFromDialog"
      @confirm="handleRegionEditorConfirm"
      @update:region="handleRegionUpdate"
      @update:questionNumber="onQuestionNumberUpdate"
      @update:questionType="onQuestionTypeUpdate"
      @update:current-image-index="handleEditorImageChange"
      @select="selectedRegionIds = $event"
    />

    <!-- Single Question Image Preview Dialog -->
    <el-dialog
      v-model="questionImagePreviewVisible"
      :title="`第 ${previewingQuestionNumber} 题 - ${getTypeLabel(previewingQuestionType)}`"
      width="80%"
      center
      destroy-on-close
    >
      <div class="flex items-center justify-center bg-gray-100 rounded-lg p-4">
        <el-image
          :src="previewingQuestionImageUrl"
          fit="contain"
          class="max-w-full max-h-[70vh]"
        />
      </div>
    </el-dialog>

    <!-- Merged Preview Dialog -->
    <el-dialog
      v-model="mergedPreviewDialogVisible"
      title="跨页合并预览"
      width="80%"
      center
      destroy-on-close
    >
      <div class="flex items-center justify-center bg-gray-100 rounded-lg p-4">
        <el-image
          v-if="mergedPreviewUrl"
          :src="mergedPreviewUrl"
          fit="contain"
          class="max-w-full max-h-[70vh]"
        />
      </div>
      <template #footer>
        <span class="text-sm text-gray-500">
          <el-icon class="mr-1"><InfoFilled /></el-icon>
          这是第一页和第二页区域合并后的实时预览效果
        </span>
      </template>
    </el-dialog>

    <!-- Extension Preview Dialog -->
    <el-dialog
      v-model="extensionPreviewDialogVisible"
      title="跨栏合并预览"
      width="80%"
      center
      destroy-on-close
    >
      <div class="flex items-center justify-center bg-gray-100 rounded-lg p-4">
        <el-image
          v-if="extensionPreviewUrl"
          :src="extensionPreviewUrl"
          fit="contain"
          class="max-w-full"
        />
      </div>
      <template #footer>
        <span class="text-sm text-gray-500">
          <el-icon class="mr-1"><InfoFilled /></el-icon>
          这是左侧区域和右侧扩展区域合并后的实时预览效果
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import {
  ArrowLeft,
  UploadFilled,
  InfoFilled,
  Crop,
  View,
  Document,
  Close,
  Edit,
  Delete,
  ZoomIn,
  ZoomOut,
  FullScreen,
  Loading,
  Rank,
  Check,
  Picture,
  Refresh,
  WarningFilled,
} from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import axios from 'axios';
import SmartBoard from '../components/smart-board/SmartBoard.vue';
import MathRenderer from '../components/MathRenderer.vue';
import { ImageKit } from '../utils/image-kit';
import { CoordinateUtils } from '../utils/coordinate-utils';
import type { IRegion, IDoublePageRegion, ICrossPageInfo } from '../shared/types/image-schema';
import QuestionRegionEditorDialog from '../components/QuestionRegionEditorDialog.vue';
import QuestionTypeBatchEditor from '../components/QuestionTypeBatchEditor.vue';
import type { EditableRegion } from '../shared/types/question-editor';

const router = useRouter();

// Refs
const boardRef = ref<InstanceType<typeof SmartBoard> | null>(null);

// Unified Region Editor Dialog state
const editableRegions = ref<EditableRegion[]>([]);
const selectedRegionIds = ref<string[]>([]);
const regionEditorDialogVisible = ref(false);
const regionEditorMode = ref<'previewOnly' | 'editable'>('editable');
const regionEditorImageUrl = ref('');
const editorImages = ref<string[]>([]);
const editorImageIndex = ref(0);

// Batch Type Editor state
const batchTypeEditorVisible = ref(false);

// Single Question Image Preview Dialog state
const questionImagePreviewVisible = ref(false);
const previewingQuestionImageUrl = ref('');
const previewingQuestionNumber = ref(0);
const previewingQuestionType = ref('');

// Helper Functions
const getQuestionTypeByNumber = (num: number): string => {
  if (num >= 1 && num <= 8) return 'choice';
  if (num >= 9 && num <= 11) return 'multiple_choice';
  if (num >= 12 && num <= 15) return 'fill';
  if (num >= 16 && num <= 19) return 'essay';
  return 'choice';
};

const getTypeTagType = (type: string) => {
  const types: any = { choice: 'success', multiple_choice: 'warning', fill: 'info', essay: 'primary' };
  return types[type] || '';
};

// State
const examName = ref('');
const examSubject = ref('数学');
const examGrade = ref('高三');
const examDate = ref<string | null>(null);
const currentImage = ref('');
const currentImageFile = ref<File | null>(null);
const slices = ref<Array<{ id: number; blob: Blob; url: string }>>([]);
const questions = ref<Array<any & {
  // Question-slice mapping
  sliceIndex?: number;
  imageIndex?: number;
  originalIndex?: number;
  // Recognition status
  isPlaceholder?: boolean;
  isRecognizing?: boolean;
  recognitionFailed?: boolean;
}>>([]);
const recognizing = ref(false);
const saving = ref(false);
const examId = ref('');

// Recognition concurrency configuration
const RECOGNITION_CONCURRENCY = 3; // Number of slices to recognize simultaneously

// Manual mode multi-image upload state
const manualModeImages = ref<Array<{
  id: string;
  url: string;
  file: File;
  // 每张图片关联的切片区域
  regions?: IRegion[];
  // 每张图片关联的已识别切片
  recognizedSlices?: Array<{ id: number; blob: Blob; url: string }>;
}>>([]);

const currentManualImageIndex = ref(0);

// Recognition progress state (unified for both manual and aliyun modes)
const recognitionProgress = ref({
  current: 0,
  total: 0,
  currentIndex: -1,
  recognizingIndex: -1,
  currentImage: '',
});

// Question drag state
const draggingQuestionIndex = ref<number | null>(null);

const recognitionTool = ref('standard');

// Board / Slicing State
const slicingDialogVisible = ref(false);
const boardMode = ref<'draw' | 'edit'>('draw');
const tempRegions = ref<IRegion[]>([]);
const activeRegionId = ref<string | null>(null);
const cutting = ref(false);

// Width lock config for double-page mode
const widthLockConfig = computed(() => {
  if (sliceMode.value === 'double' &&
      doublePageStep.value === 2 &&
      currentDoubleRegion.value) {
    return {
      enabled: true,
      x: currentDoubleRegion.value.topPage.x,
      w: currentDoubleRegion.value.topPage.w,
    };
  }
  return undefined;
});

// Instruction panel tab state
const instructionTab = ref('basic');

// Double-page mode state (MVP - 仅支持2页)
const sliceMode = ref<'single' | 'double'>('single');
const doublePageIndex = ref<number | null>(null);
const doublePageStep = ref(0); // 0=未开始, 1=第一页框选完成, 2=第二页框选完成
const currentDoubleRegion = ref<{
  id: string;
  type: 'double_page_question';
  label: string;
  topPage: { pageIndex: number; x: number; y: number; w: number; h: number };
  bottomPage: { pageIndex: number; x: number; y: number; w: number; h: number };
} | null>(null);

// Slice list drag state
const draggingSliceIndex = ref<number | null>(null);

// Pending merged slices state (for extension confirmation flow)
const pendingMergedSlices = ref<Array<{ id: number; blob: Blob; url: string }>>([]);
const draggingPendingSliceIndex = ref<number | null>(null);

// Edit Dialog State
const editDialogVisible = ref(false);
const editingQuestion = ref<any>(null);
const editingQuestionIndex = ref(-1);

// Merged preview state
const mergedPreviewUrl = ref<string | null>(null);
const isGeneratingPreview = ref(false);
const mergedPreviewDialogVisible = ref(false);

// SmartBoard extension mode state for cross-column questions
const smartBoardExtensionMode = ref({
  isActive: false,
  originalRegionId: null as string | null,
  extensionRegionId: null as string | null,
  step: 0 as 0 | 1 | 2,
});

// Extension preview state
const extensionPreviewUrl = ref<string | null>(null);
const extensionPreviewBlob = ref<Blob | null>(null);
const extensionPreviewDialogVisible = ref(false);

// Navigation
const goBack = () => {
  router.push({ name: 'Exams' });
};

// Upload Handling
const beforeUpload = (file: File) => {
  const isLt10M = file.size / 1024 / 1024 < 10;
  if (!isLt10M) {
    ElMessage.error('文件大小不能超过 10MB!');
    return false;
  }
  return true;
};

const clearImage = () => {
  // 清除当前图片的切片状态
  if (currentManualImageIndex.value >= 0 && manualModeImages.value[currentManualImageIndex.value]) {
    manualModeImages.value[currentManualImageIndex.value].regions = [];
    manualModeImages.value[currentManualImageIndex.value].recognizedSlices = [];
  }

  currentImage.value = '';
  currentImageFile.value = null;
  slices.value = [];
  questions.value = [];
  tempRegions.value = [];
};

// Watch for region changes during cross-page mode to update preview
watch(() => [tempRegions.value, sliceMode.value, doublePageStep.value], async () => {
  if (sliceMode.value === 'double' && doublePageStep.value === 2 && currentDoubleRegion.value) {
    await updateMergedPreview();
  } else {
    mergedPreviewUrl.value = null;
  }
}, { deep: true });

// Generate real-time merged preview
const updateMergedPreview = async () => {
  if (!currentDoubleRegion.value || !tempRegions.value[0]) return;

  isGeneratingPreview.value = true;
  try {
    const topImg = manualModeImages.value[currentDoubleRegion.value.topPage.pageIndex];
    const bottomImg = manualModeImages.value[currentDoubleRegion.value.bottomPage.pageIndex];

    // Use current temp region for bottom page (it's being adjusted)
    const bottomRegion = tempRegions.value[0];

    const blob = await ImageKit.extractDoublePageRegion(
      topImg.url,
      bottomImg.url,
      currentDoubleRegion.value.topPage,
      {
        x: bottomRegion.x,  // Use user's adjusted X position
        y: bottomRegion.y,
        w: currentDoubleRegion.value.topPage.w,  // Keep width locked from first page
        h: bottomRegion.h,
      },
      20 // 20px gap
    );

    // Clean up previous preview URL
    if (mergedPreviewUrl.value) {
      URL.revokeObjectURL(mergedPreviewUrl.value);
    }

    mergedPreviewUrl.value = URL.createObjectURL(blob);
  } catch (error) {
    console.error('Failed to generate merged preview:', error);
  } finally {
    isGeneratingPreview.value = false;
  }
};

// Get all slices from all manual mode images, sorted by image order
const allManualSlices = computed(() => {
  const allSlices: Array<{
    id: number;
    blob: Blob;
    url: string;
    imageIndex: number;
    originalIndex: number;
    isCrossPage?: boolean;
    crossPageInfo?: any;
  }> = [];

  // First, collect all slices with their image index and original order
  manualModeImages.value.forEach((img, imgIndex) => {
    if (imgIndex === currentManualImageIndex.value) {
      // Current image - use slices.value
      slices.value.forEach((slice: any, sliceIndex: number) => {
        allSlices.push({
          id: slice.id,
          blob: slice.blob,
          url: slice.url,
          imageIndex: imgIndex,
          originalIndex: sliceIndex,
          isCrossPage: slice.isCrossPage,
          crossPageInfo: slice.crossPageInfo,
        });
      });
    } else if (img.recognizedSlices && img.recognizedSlices.length > 0) {
      // Other images - use their recognizedSlices
      img.recognizedSlices.forEach((slice: any, sliceIndex: number) => {
        allSlices.push({
          id: slice.id,
          blob: slice.blob,
          url: slice.url,
          imageIndex: imgIndex,
          originalIndex: sliceIndex,
          isCrossPage: slice.isCrossPage,
          crossPageInfo: slice.crossPageInfo,
        });
      });
    }
  });

  // Sort by imageIndex first, then by originalIndex within each image
  allSlices.sort((a, b) => {
    if (a.imageIndex !== b.imageIndex) {
      return a.imageIndex - b.imageIndex;
    }
    return a.originalIndex - b.originalIndex;
  });

  return allSlices;
});

// Manual mode multi-image management functions
const handleManualFileChange = (file: any) => {
  if (!beforeUpload(file.raw)) return false;

  const reader = new FileReader();
  reader.onload = async (e) => {
    const url = e.target?.result as string;

    // 检查图片尺寸
    const sizeInfo = await ImageKit.checkImageSize(url);
    if (!sizeInfo.isValid || sizeInfo.needsSplit) {
      ElMessage.error(`图片尺寸过大，请手动拆分`);
      return;
    }

    manualModeImages.value.push({
      id: Date.now() + Math.random().toString(36).substring(2),
      file: file.raw,
      url,
    });

    // 如果是第一张图片，设置为当前图片
    if (manualModeImages.value.length === 1) {
      currentManualImageIndex.value = 0;
      currentImage.value = url;
    }

    ElMessage.success('图片上传成功');
  };
  reader.readAsDataURL(file.raw);
  return false;
};

const clearManualImages = () => {
  manualModeImages.value = [];
  currentManualImageIndex.value = 0;
  currentImage.value = '';
  slices.value = [];
  questions.value = [];
  tempRegions.value = [];
};

const removeManualImage = (index: number) => {
  manualModeImages.value.splice(index, 1);
  if (manualModeImages.value.length === 0) {
    clearManualImages();
  } else if (currentManualImageIndex.value >= manualModeImages.value.length) {
    currentManualImageIndex.value = manualModeImages.value.length - 1;
  } else if (currentManualImageIndex.value > index) {
    // 如果删除的是当前图片之前的图片，需要调整索引
    currentManualImageIndex.value--;
  }
  // 更新当前图片
  if (manualModeImages.value.length > 0) {
    const img = manualModeImages.value[currentManualImageIndex.value];
    currentImage.value = img.url;
    tempRegions.value = img.regions ? [...img.regions] : [];
    slices.value = img.recognizedSlices ? [...img.recognizedSlices] : [];
  }
};

const switchManualImage = (index: number) => {
  // 1. 保存当前图片的切片状态
  if (manualModeImages.value[currentManualImageIndex.value]) {
    manualModeImages.value[currentManualImageIndex.value].regions = [...tempRegions.value];
    manualModeImages.value[currentManualImageIndex.value].recognizedSlices = [...slices.value];
  }

  // 2. 切换到新图片
  currentManualImageIndex.value = index;
  currentImage.value = manualModeImages.value[index].url;

  // 3. 加载新图片的切片状态
  const targetImage = manualModeImages.value[index];
  tempRegions.value = targetImage.regions ? [...targetImage.regions] : [];
  slices.value = targetImage.recognizedSlices ? [...targetImage.recognizedSlices] : [];

  // 4. 跨页模式第二页：应用宽度锁定预览
  if (sliceMode.value === 'double' && doublePageStep.value === 2 && currentDoubleRegion.value) {
    boardMode.value = 'edit'; // Switch to edit mode

    // 基于第一页框选高度计算第二页预览区域的初始高度
    // 假设题目跨两页，第二页默认使用第一页高度的 60-80%
    const topPageHeight = currentDoubleRegion.value.topPage.h;
    const estimatedBottomHeight = Math.min(0.5, Math.max(0.2, topPageHeight * 0.7));

    tempRegions.value = [{
      id: `width_lock_preview_${Date.now()}`,
      type: 'question_stem',
      x: currentDoubleRegion.value.topPage.x,
      y: 0.05,  // 从顶部开始，给用户更多调整空间
      w: currentDoubleRegion.value.topPage.w,
      h: estimatedBottomHeight,  // 基于第一页高度估算
      isWidthLocked: true,
      label: '第二页 (宽度锁定)',
    }];
    activeRegionId.value = tempRegions.value[0].id; // Auto-select the region
  }
};

// --- SmartBoard Actions ---
const openSlicingDialog = () => {
  if (!currentImage.value) {
    ElMessage.warning('请先上传图片');
    return;
  }
  slicingDialogVisible.value = true;
};

const handleRegionAdd = async (region: IRegion) => {
  // Handle double-page mode flow
  if (sliceMode.value === 'double' && currentDoubleRegion.value) {
    if (doublePageStep.value === 1) {
      // First page selection complete
      currentDoubleRegion.value.topPage = {
        pageIndex: doublePageIndex.value!,
        x: region.x,
        y: region.y,
        w: region.w,
        h: region.h,
      };

      // Clear region and move to second page
      tempRegions.value = [];
      doublePageStep.value = 2;
      switchManualImage(doublePageIndex.value! + 1);
      ElMessage.info('请在第二页框选题目下半部分（宽度已锁定）');
    } else if (doublePageStep.value === 2) {
      // Second page selection complete
      // Use tempRegions[0] if it exists and is width-locked (user adjusted preview)
      // Otherwise use the newly drawn region
      const bottomRegion = tempRegions.value[0]?.isWidthLocked ? tempRegions.value[0] : region;

      currentDoubleRegion.value.bottomPage = {
        pageIndex: doublePageIndex.value! + 1,
        x: bottomRegion.x,  // Use user's adjusted X position (for 2-column layouts)
        y: bottomRegion.y,
        w: currentDoubleRegion.value.topPage.w,  // Keep width locked from first page
        h: bottomRegion.h,
      };

      // Generate the double-page slice
      await generateDoublePageSlice();

      // Reset and close dialog
      tempRegions.value = [];
      doublePageStep.value = 0;
      currentDoubleRegion.value = null;
      slicingDialogVisible.value = false;
    }
  } else {
    // Single page mode - original logic
    tempRegions.value.push({
      ...region,
      label: `题目 ${tempRegions.value.length + 1}`
    });
    activeRegionId.value = region.id;
  }
};

const handleRegionRemove = (id: string) => {
  const index = tempRegions.value.findIndex(r => r.id === id);
  if (index !== -1) {
    tempRegions.value.splice(index, 1);
    activeRegionId.value = null;
    // Renumber labels
    tempRegions.value.forEach((r, idx) => {
      r.label = `题目 ${idx + 1}`;
    });
  }
};

// Handle region change (for real-time preview updates)
const handleRegionChange = (region: IRegion) => {
  // The region object is already updated by reference
  // This function exists to trigger reactivity if needed

  // If extension mode is active and region changed, update preview
  if (smartBoardExtensionMode.value.isActive &&
      smartBoardExtensionMode.value.step === 2 &&
      region.id === smartBoardExtensionMode.value.extensionRegionId) {
    const originalRegion = tempRegions.value.find(r => r.id === smartBoardExtensionMode.value.originalRegionId);
    if (originalRegion) {
      generateExtensionPreview(originalRegion, region);
    }
  }
};

// --- SmartBoard Extension Mode Handlers ---
// Start extension mode when user clicks the extension button
const handleSmartBoardExtensionStart = (regionId: string) => {
  const region = tempRegions.value.find(r => r.id === regionId);
  if (!region) return;

  // Immediately create extension region
  const extensionRegion = createSmartBoardExtensionRegion(region);
  if (extensionRegion) {
    tempRegions.value.push(extensionRegion);

    // Update original region's metadata
    region.meta = region.meta || {};
    region.meta.isExtendedBy = extensionRegion.id;

    smartBoardExtensionMode.value = {
      isActive: true,
      originalRegionId: regionId,
      extensionRegionId: extensionRegion.id,
      step: 2, // Move to step 2 to show confirm button
    };

    // Select the extension region for editing
    activeRegionId.value = extensionRegion.id;

    // Generate preview
    generateExtensionPreview(region, extensionRegion);

    ElMessage.info('已创建扩展区域，调整后点击绿色确认按钮完成合并');
  }
};

// Enable extension mode (show extension button) when a region is selected
const enableExtensionMode = (regionId: string) => {
  smartBoardExtensionMode.value = {
    isActive: true,
    originalRegionId: null,
    extensionRegionId: null,
    step: 1, // Step 1: show extension button
  };
};

// Watch for region selection changes to enable extension mode
watch(activeRegionId, (newId) => {
  // When no region is selected, reset extension mode
  if (!newId) {
    smartBoardExtensionMode.value.isActive = false;
    return;
  }

  const region = tempRegions.value.find(r => r.id === newId);
  if (!region) return;

  // If selecting an extension region during step 2, keep current mode
  if (smartBoardExtensionMode.value.step === 2 && region.meta?.isExtension) {
    return;
  }

  // If selecting the original region during step 2, keep current mode
  if (smartBoardExtensionMode.value.step === 2 && newId === smartBoardExtensionMode.value.originalRegionId) {
    return;
  }

  // Check if this region can be extended (not already an extension or extended)
  if (!region.meta?.isExtension && !region.meta?.isExtendedBy) {
    // Enable extension mode with step 1 to show the extension button
    smartBoardExtensionMode.value = {
      isActive: true,
      originalRegionId: null,
      extensionRegionId: null,
      step: 1,
    };
  } else {
    // Region is already part of an extension, disable extension mode
    smartBoardExtensionMode.value.isActive = false;
    smartBoardExtensionMode.value.step = 0;
  }
});

// Create extension region to the right of the original region
const createSmartBoardExtensionRegion = (originalRegion: IRegion): IRegion | null => {
  // Calculate extension X position (right side of original region, with small gap)
  const extensionX = Math.min(originalRegion.x + originalRegion.w + 0.02, 0.95);

  return {
    id: 'ext_' + Date.now(),
    type: 'question_stem',
    x: extensionX,
    y: originalRegion.y,
    w: Math.min(originalRegion.w, 0.95 - extensionX), // Ensure width doesn't exceed image
    h: originalRegion.h,
    isWidthLocked: false, // Allow full resizing for extension region
    meta: {
      isExtension: true,
      extensionOf: originalRegion.id,
    },
  };
};

// Confirm extension merge
const handleSmartBoardExtensionConfirm = async () => {
  const { originalRegionId, extensionRegionId } = smartBoardExtensionMode.value;
  if (!originalRegionId || !extensionRegionId) return;

  const originalRegion = tempRegions.value.find(r => r.id === originalRegionId);
  const extensionRegion = tempRegions.value.find(r => r.id === extensionRegionId);
  if (!originalRegion || !extensionRegion) return;

  if (!currentImage.value) {
    ElMessage.error('无法获取当前图片');
    return;
  }

  try {
    // Use ImageKit to generate merged slice (vertical merge for cross-column questions)
    const blob = await ImageKit.extractVerticalMergedRegion(
      currentImage.value,
      originalRegion,
      extensionRegion,
      0 // gap
    );

    // Generate slice URL
    const url = URL.createObjectURL(blob);

    // Remove original and extension regions
    tempRegions.value = tempRegions.value.filter(
      r => r.id !== originalRegionId && r.id !== extensionRegionId
    );

    // Add to pending merged slices (will be added to slices when "confirm slices" is clicked)
    pendingMergedSlices.value.push({
      id: Date.now(),
      blob,
      url,
    });

    ElMessage.success('合并切片已添加，请点击"确认切片"完成');
  } catch (error) {
    console.error('合并失败:', error);
    ElMessage.error('合并失败');
  }

  // Reset extension mode
  resetSmartBoardExtensionMode();
};

// Cancel extension mode
const handleSmartBoardExtensionCancel = () => {
  const { extensionRegionId, originalRegionId } = smartBoardExtensionMode.value;

  // Remove extension region
  if (extensionRegionId) {
    tempRegions.value = tempRegions.value.filter(r => r.id !== extensionRegionId);
  }

  // Clear original region's metadata
  if (originalRegionId) {
    const originalRegion = tempRegions.value.find(r => r.id === originalRegionId);
    if (originalRegion && originalRegion.meta) {
      delete originalRegion.meta.isExtendedBy;
    }
  }

  resetSmartBoardExtensionMode();
  ElMessage.info('已取消扩展模式');
};

// Reset extension mode state
const resetSmartBoardExtensionMode = () => {
  smartBoardExtensionMode.value = {
    isActive: false,
    originalRegionId: null,
    extensionRegionId: null,
    step: 0,
  };
  if (extensionPreviewUrl.value) {
    URL.revokeObjectURL(extensionPreviewUrl.value);
    extensionPreviewUrl.value = null;
  }
  extensionPreviewBlob.value = null;
};

// Generate extension preview
const generateExtensionPreview = async (originalRegion: IRegion, extensionRegion: IRegion) => {
  if (!currentImage.value) return;

  try {
    const blob = await ImageKit.extractVerticalMergedRegion(
      currentImage.value,
      originalRegion,
      extensionRegion,
      0 // gap
    );
    if (extensionPreviewUrl.value) {
      URL.revokeObjectURL(extensionPreviewUrl.value);
    }
    extensionPreviewUrl.value = URL.createObjectURL(blob);
    extensionPreviewBlob.value = blob;
  } catch (error) {
    console.error('生成预览失败:', error);
  }
};

// Slice list drag handlers
const handleSliceDragStart = (index: number) => {
  draggingSliceIndex.value = index;
};

const handleSliceDragOver = (e: DragEvent, index: number) => {
  e.preventDefault();
  if (draggingSliceIndex.value === null || draggingSliceIndex.value === index) return;

  // Swap elements
  const draggedItem = tempRegions.value[draggingSliceIndex.value];
  tempRegions.value.splice(draggingSliceIndex.value, 1);
  tempRegions.value.splice(index, 0, draggedItem);

  draggingSliceIndex.value = index;

  // Renumber labels
  tempRegions.value.forEach((r, idx) => {
    r.label = `题目 ${idx + 1}`;
  });
};

const handleSliceDragEnd = () => {
  draggingSliceIndex.value = null;
};

// Main slice list drag handlers (for allManualSlices - current image only)
// Get the index in slices.value for a given allManualSlices index (only for current image)
const getSlicesIndex = (allSlicesIndex: number): number | null => {
  const slice = allManualSlices.value[allSlicesIndex];
  if (!slice || slice.imageIndex !== currentManualImageIndex.value) return null;

  // Find the index in slices.value that corresponds to this slice
  return slices.value.findIndex(s => s.id === slice.id);
};

const handleMainSliceDragStart = (allSlicesIndex: number) => {
  const slicesIndex = getSlicesIndex(allSlicesIndex);
  if (slicesIndex !== null) {
    draggingSliceIndex.value = slicesIndex;
  }
};

const handleMainSliceDragOver = (e: DragEvent, allSlicesIndex: number) => {
  e.preventDefault();
  const targetSlicesIndex = getSlicesIndex(allSlicesIndex);

  // Only allow drag within current image slices
  if (draggingSliceIndex.value === null || targetSlicesIndex === null) return;
  if (draggingSliceIndex.value === targetSlicesIndex) return;

  // Swap elements in slices.value
  const draggedItem = slices.value[draggingSliceIndex.value];
  slices.value.splice(draggingSliceIndex.value, 1);
  slices.value.splice(targetSlicesIndex, 0, draggedItem);

  draggingSliceIndex.value = targetSlicesIndex;
};

const handleMainSliceDragEnd = () => {
  draggingSliceIndex.value = null;
};

const isMainSliceBeingDragged = (allSlicesIndex: number) => {
  const slicesIndex = getSlicesIndex(allSlicesIndex);
  return slicesIndex !== null && draggingSliceIndex.value === slicesIndex;
};

// Check if slice belongs to current image (for enabling drag)
const isCurrentImageSlice = (slice: any) => {
  return slice.imageIndex === currentManualImageIndex.value;
};

// Pending merged slices drag handlers
const handlePendingSliceDragStart = (index: number) => {
  draggingPendingSliceIndex.value = index;
};

const handlePendingSliceDragOver = (e: DragEvent, index: number) => {
  e.preventDefault();
  if (draggingPendingSliceIndex.value === null || draggingPendingSliceIndex.value === index) return;

  // Swap elements in pendingMergedSlices
  const draggedItem = pendingMergedSlices.value[draggingPendingSliceIndex.value];
  pendingMergedSlices.value.splice(draggingPendingSliceIndex.value, 1);
  pendingMergedSlices.value.splice(index, 0, draggedItem);

  draggingPendingSliceIndex.value = index;
};

const handlePendingSliceDragEnd = () => {
  draggingPendingSliceIndex.value = null;
};

const isPendingSliceBeingDragged = (index: number) => {
  return draggingPendingSliceIndex.value === index;
};

// --- Double-page mode functions ---
const startDoublePageMode = () => {
  sliceMode.value = 'double';
  if (manualModeImages.value.length >= 2) {
    // Set default to current image if possible, otherwise first page
    if (currentManualImageIndex.value < manualModeImages.value.length - 1) {
      doublePageIndex.value = currentManualImageIndex.value;
    } else {
      doublePageIndex.value = 0;
    }
  }
};

const startDoublePageSelection = () => {
  if (doublePageIndex.value === null) {
    ElMessage.warning('请先选择起始页');
    return;
  }

  // Reset state
  doublePageStep.value = 1;
  tempRegions.value = [];

  // Create double-page region object
  currentDoubleRegion.value = {
    id: `double_${Date.now()}`,
    type: 'double_page_question',
    label: `跨页题目 ${questions.value.length + 1}`,
    topPage: {
      pageIndex: doublePageIndex.value,
      x: 0, y: 0, w: 0, h: 0,
    },
    bottomPage: {
      pageIndex: doublePageIndex.value + 1,
      x: 0, y: 0, w: 0, h: 0,
    },
  };

  // Switch to first page and open dialog
  switchManualImage(doublePageIndex.value);
  slicingDialogVisible.value = true;
  ElMessage.info('请在第一页框选题目上半部分');
};

const cancelDoublePageSelection = () => {
  doublePageStep.value = 0;
  currentDoubleRegion.value = null;
  tempRegions.value = [];
  slicingDialogVisible.value = false;
};

const autoDetectLayout = async () => {
  if (!currentImage.value) return;
  cutting.value = true;
  try {
    // 使用阿里云 OCR API（与阿里云模式一致）
    const formData = new FormData();
    // 将 base64 URL 转为 File
    const blob = await fetch(currentImage.value).then(r => r.blob());
    const file = new File([blob], 'image.jpg', { type: 'image/jpeg' });
    formData.append('file', file);
    formData.append('subject', examSubject.value);
    formData.append('grade', examGrade.value);
    formData.append('imageType', 'scan');
    formData.append('cutType', 'question');

    const res = await axios.post('/api/aliyun-ocr/cut-questions-file', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });

    // 转换 bboxPoints 或 bbox 到 IRegion 格式
    const img = await ImageKit.loadImage(currentImage.value);
    const { naturalWidth, naturalHeight } = img;

    const detected: IRegion[] = res.data.questions.map((q: any, idx: number) => {
      // 优先使用 bboxPoints（四点坐标）
      if (q.bboxPoints && q.bboxPoints.length >= 4) {
        const xs = q.bboxPoints.map((p: any) => p.x);
        const ys = q.bboxPoints.map((p: any) => p.y);
        const x = Math.min(...xs) / naturalWidth;
        const y = Math.min(...ys) / naturalHeight;
        const w = (Math.max(...xs) - Math.min(...xs)) / naturalWidth;
        const h = (Math.max(...ys) - Math.min(...ys)) / naturalHeight;
        return {
          id: `ai_${Date.now()}_${idx}`,
          type: 'question_stem',
          x, y, w, h,
          label: `题目 ${tempRegions.value.length + idx + 1}`,
          meta: { aiData: q }
        };
      }
      // 降级使用 bbox [x1, y1, x2, y2]
      else if (q.bbox && q.bbox.length === 4) {
        const [x1, y1, x2, y2] = q.bbox;
        return {
          id: `ai_${Date.now()}_${idx}`,
          type: 'question_stem',
          x: x1 / naturalWidth,
          y: y1 / naturalHeight,
          w: (x2 - x1) / naturalWidth,
          h: (y2 - y1) / naturalHeight,
          label: `题目 ${tempRegions.value.length + idx + 1}`,
          meta: { aiData: q }
        };
      }
      return null;
    }).filter(Boolean);

    tempRegions.value.push(...detected);
    ElMessage.success(`识别到 ${detected.length} 道题目`);
  } catch (error) {
    ElMessage.error('自动布局失败');
  } finally {
    cutting.value = false;
  }
};

const confirmSlices = async () => {
  if (tempRegions.value.length === 0) return;

  // Double-page mode special handling
  if (sliceMode.value === 'double' && doublePageStep.value === 2 && currentDoubleRegion.value) {
    // Use the user's adjusted preview region as the bottom region
    const bottomRegion = tempRegions.value[0];

    currentDoubleRegion.value.bottomPage = {
      pageIndex: doublePageIndex.value! + 1,
      x: bottomRegion.x,
      y: bottomRegion.y,
      w: currentDoubleRegion.value.topPage.w,
      h: bottomRegion.h,
    };

    // Generate merged slice
    await generateDoublePageSlice();

    // Reset state and close dialog
    tempRegions.value = [];
    doublePageStep.value = 0;
    currentDoubleRegion.value = null;
    slicingDialogVisible.value = false;
    return;
  }

  // Single page mode normal processing
  try {
    const results = await ImageKit.sliceImage(currentImage.value, tempRegions.value);

    // Convert ISliceResult to our local slices format
    const newSlices = results.map((res, idx) => ({
      id: Date.now() + idx,
      blob: res.blob,
      url: URL.createObjectURL(res.blob)
    }));

    slices.value.push(...newSlices);
    slicingDialogVisible.value = false;
    ElMessage.success(`已生成 ${newSlices.length} 个切片`);
  } catch (error) {
    ElMessage.error('生成切片失败');
  }

  // Add any pending merged slices to the main slices array
  if (pendingMergedSlices.value.length > 0) {
    slices.value.push(...pendingMergedSlices.value);
    ElMessage.success(`已添加 ${pendingMergedSlices.value.length} 个合并切片`);
    pendingMergedSlices.value = [];
  }
};

// Generate double-page slice and add to slices array (consistent with single-page mode)
const generateDoublePageSlice = async () => {
  if (!currentDoubleRegion.value) return;

  try {
    const topImg = manualModeImages.value[currentDoubleRegion.value.topPage.pageIndex];
    const bottomImg = manualModeImages.value[currentDoubleRegion.value.bottomPage.pageIndex];

    const blob = await ImageKit.extractDoublePageRegion(
      topImg.url,
      bottomImg.url,
      currentDoubleRegion.value.topPage,
      currentDoubleRegion.value.bottomPage,
      20 // 20px gap
    );

    const mergedUrl = URL.createObjectURL(blob);

    // Add to slices array (consistent with single-page mode)
    // Store cross-page metadata for later use during recognition
    const sliceId = Date.now();
    slices.value.push({
      id: sliceId,
      blob: blob,
      url: mergedUrl,
      isCrossPage: true,
      crossPageInfo: {
        pageIndices: [
          currentDoubleRegion.value.topPage.pageIndex,
          currentDoubleRegion.value.bottomPage.pageIndex
        ],
        pageRegions: [
          currentDoubleRegion.value.topPage,
          currentDoubleRegion.value.bottomPage
        ],
        mergedImageUrl: mergedUrl,
        originalImageUrls: [topImg.url, bottomImg.url],
        createdAt: new Date(),
      },
    });

    ElMessage.success('跨页切片已生成');
  } catch (error) {
    ElMessage.error('生成跨页切片失败');
  }
};

// --- Recognition Logic ---
const recognizeSlices = async () => {
  // Get all slices sorted by image order (now includes cross-page slices)
  const allSlices = allManualSlices.value;

  if (allSlices.length === 0) {
    ElMessage.warning('请先添加切片');
    return;
  }

  recognizing.value = true;
  const startNum = questions.value.length + 1;
  let successCount = 0;
  let failCount = 0;

  // Initialize progress
  recognitionProgress.value = {
    current: 0,
    total: allSlices.length,
    currentIndex: -1,
    recognizingIndex: -1,
  };

  // Add placeholder questions for each slice
  const placeholderIndices: number[] = [];
  allSlices.forEach((slice, idx) => {
    const placeholderQuestion = {
      id: slice.id,
      number: startNum + idx,
      type: 'essay', // 默认类型
      content: '',
      options: [],
      maxScore: 10,
      imageUrl: slice.url,
      sliceImageIndex: slice.imageIndex,
      sliceOriginalIndex: slice.originalIndex,
      isCrossPage: slice.isCrossPage,
      crossPageInfo: slice.crossPageInfo,
      isPlaceholder: true,
      isRecognizing: true,
      recognitionFailed: false,
      originalImageUrl: slice.isCrossPage
        ? slice.crossPageInfo?.originalImageUrls?.[0] || currentImage.value
        : (manualModeImages.value[slice.imageIndex]?.url || currentImage.value),
    };
    questions.value.push(placeholderQuestion);
    placeholderIndices.push(questions.value.length - 1);
  });

  // Concurrent recognition function for a single slice
  const recognizeSlice = async (slice: any, index: number, questionIndex: number): Promise<void> => {
    recognitionProgress.value.recognizingIndex = index;

    // Mark current question as recognizing
    if (questions.value[questionIndex]) {
      questions.value[questionIndex].isRecognizing = true;
    }

    try {
      const formData = new FormData();
      formData.append('files', slice.blob, `slice_${index}.png`);

      if (examId.value) formData.append('examId', examId.value);
      formData.append('tool', recognitionTool.value);

      // Handle cross-page slices
      if (slice.isCrossPage && slice.crossPageInfo) {
        formData.append('isCrossPage', 'true');
        formData.append('pageIndices', slice.crossPageInfo.pageIndices.join(','));
      }

      const res = await axios.post('/api/exams/recognize-slices', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
      });

      if (res.data._id) examId.value = res.data._id;

      const newQuestions = res.data.questions || [];

      if (newQuestions.length > 0) {
        // Recognition succeeded - replace placeholder with actual question(s)
        const firstQ = newQuestions[0];
        questions.value[questionIndex] = {
          ...firstQ,
          id: slice.id,
          number: startNum + index, // Temporary number, will be renumbered later
          sliceImageIndex: slice.imageIndex,
          sliceOriginalIndex: slice.originalIndex,
          isCrossPage: slice.isCrossPage,
          crossPageInfo: slice.crossPageInfo,
          isPlaceholder: false,
          isRecognizing: false,
          recognitionFailed: false,
          originalImageUrl: slice.isCrossPage
            ? slice.crossPageInfo?.originalImageUrls?.[0] || currentImage.value
            : (manualModeImages.value[slice.imageIndex]?.url || currentImage.value),
        };

        // Add remaining questions if any
        for (let j = 1; j < newQuestions.length; j++) {
          questions.value.push({
            ...newQuestions[j],
            number: startNum + index + j,
            sliceImageIndex: slice.imageIndex,
            sliceOriginalIndex: slice.originalIndex,
            isPlaceholder: false,
            originalImageUrl: slice.isCrossPage
              ? slice.crossPageInfo?.originalImageUrls?.[0] || currentImage.value
              : (manualModeImages.value[slice.imageIndex]?.url || currentImage.value),
          });
        }
        successCount++;
      } else {
        // No questions returned - keep placeholder but mark as failed
        questions.value[questionIndex].isRecognizing = false;
        questions.value[questionIndex].recognitionFailed = true;
        failCount++;
      }

    } catch (error) {
      console.error(`Failed to recognize slice ${index}:`, error);
      // Keep placeholder but mark as failed
      if (questions.value[questionIndex]) {
        questions.value[questionIndex].isRecognizing = false;
        questions.value[questionIndex].recognitionFailed = true;
      }
      failCount++;
    }

    recognitionProgress.value.current = index + 1;
  };

  // Create batches for concurrent processing
  const batches: Array<typeof allSlices> = [];
  for (let i = 0; i < allSlices.length; i += RECOGNITION_CONCURRENCY) {
    batches.push(allSlices.slice(i, i + RECOGNITION_CONCURRENCY));
  }

  // Process each batch concurrently
  for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
    const batch = batches[batchIndex];
    const promises = batch.map((slice, i) => {
      const globalIndex = batchIndex * RECOGNITION_CONCURRENCY + i;
      const questionIndex = placeholderIndices[globalIndex];
      return recognizeSlice(slice, globalIndex, questionIndex);
    });

    await Promise.all(promises);
  }

  // Filter out pure placeholders (keep failed ones and recognized ones)
  const validQuestions = questions.value.filter(q => !q.isPlaceholder || q.recognitionFailed);

  // Sort questions by their original placeholder index to maintain order
  validQuestions.sort((a, b) => {
    const aIdx = placeholderIndices.indexOf(questions.value.indexOf(a));
    const bIdx = placeholderIndices.indexOf(questions.value.indexOf(b));
    return aIdx - bIdx;
  });

  // Renumber all questions sequentially
  questions.value = validQuestions.map((q, idx) => ({
    ...q,
    number: idx + 1,
  }));

  // Don't clear slices after recognition - keep them for re-recognition
  // Reset progress
  recognitionProgress.value = {
    current: 0,
    total: 0,
    currentIndex: -1,
    recognizingIndex: -1,
  };

  // Clear all isRecognizing flags to ensure UI state is clean
  questions.value.forEach(q => {
    q.isRecognizing = false;
  });

  recognizing.value = false;

  if (successCount > 0) {
    ElMessage.success(`识别成功，共 ${successCount} 道题${failCount > 0 ? `，失败 ${failCount} 个` : ''}`);
  } else if (failCount > 0) {
    ElMessage.warning(`识别失败，共 ${failCount} 个切片，请点击重新识别按钮重试`);
  } else {
    ElMessage.error('识别失败，请重试');
  }
};

// Re-recognize a single question (works for both failed and successful questions)
const reRecognizeQuestion = async (questionIndex: number) => {
  const question = questions.value[questionIndex];
  if (!question) {
    return;
  }

  // Prevent duplicate recognition
  if (question.isRecognizing) {
    return;
  }

  question.isRecognizing = true;
  question.recognitionFailed = false;

  try {
    // Find the corresponding slice
    const allSlices = allManualSlices.value;
    // Try to find by id first (for cross-page slices), then fallback to imageIndex/originalIndex
    let slice = allSlices.find(s => s.id === question.id);
    if (!slice) {
      slice = allSlices.find(s =>
        s.imageIndex === question.sliceImageIndex &&
        s.originalIndex === question.sliceOriginalIndex
      );
    }

    if (!slice) {
      throw new Error('找不到对应的切片，可能已被清除');
    }

    const formData = new FormData();
    formData.append('files', slice.blob, `retry_slice_${question.sliceOriginalIndex ?? question.id}.png`);

    if (examId.value) formData.append('examId', examId.value);
    formData.append('tool', recognitionTool.value);

    // Handle cross-page slices
    if (slice.isCrossPage && slice.crossPageInfo) {
      formData.append('isCrossPage', 'true');
      formData.append('pageIndices', slice.crossPageInfo.pageIndices.join(','));
    }

    const res = await axios.post('/api/exams/recognize-slices', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });

    if (res.data._id) examId.value = res.data._id;

    const newQuestions = res.data.questions || [];

    if (newQuestions.length > 0) {
      // Update question with recognized data
      const updatedQuestion = {
        ...newQuestions[0],
        id: question.id,
        number: question.number,
        sliceImageIndex: question.sliceImageIndex,
        sliceOriginalIndex: question.sliceOriginalIndex,
        isCrossPage: question.isCrossPage,
        crossPageInfo: question.crossPageInfo,
        isPlaceholder: false,
        isRecognizing: false,
        recognitionFailed: false,
        originalImageUrl: question.originalImageUrl,
      };
      questions.value[questionIndex] = updatedQuestion;
      ElMessage.success(`第 ${question.number} 题重新识别成功`);
    } else {
      question.isRecognizing = false;
      question.recognitionFailed = true;
      ElMessage.warning('识别返回为空，请重试');
    }

  } catch (error) {
    console.error('Re-recognition failed:', error);
    question.isRecognizing = false;
    question.recognitionFailed = true;
    ElMessage.error(`第 ${question.number} 题重新识别失败`);
  }
};

// --- Question Management ---
const editQuestion = (questionOrIndex: any) => {
  // Support both question object and index for backward compatibility
  let question;
  let actualIndex;

  if (typeof questionOrIndex === 'number') {
    actualIndex = questionOrIndex;
    question = questions.value[questionOrIndex];
  } else {
    question = questionOrIndex;
    actualIndex = questions.value.findIndex(q => q === questionOrIndex || q.number === questionOrIndex.number);
  }

  editingQuestionIndex.value = actualIndex;
  editingQuestion.value = { ...question };
  editDialogVisible.value = true;
};

const saveQuestionEdit = () => {
  if (editingQuestionIndex.value >= 0) {
    questions.value[editingQuestionIndex.value] = { ...editingQuestion.value };
    editDialogVisible.value = false;
    ElMessage.success('修改已保存');
  }
};

const removeQuestion = (questionOrIndex: any) => {
  // Support both question object and index for backward compatibility
  let actualIndex;

  if (typeof questionOrIndex === 'number') {
    actualIndex = questionOrIndex;
  } else {
    actualIndex = questions.value.findIndex(q => q === questionOrIndex || q.number === questionOrIndex.number);
  }

  if (actualIndex >= 0) {
    questions.value.splice(actualIndex, 1);
    questions.value.forEach((q, idx) => q.number = idx + 1);
    ElMessage.success('题目已删除');
  }
};

const removeSlice = (index: number) => {
  // Find the slice from allManualSlices
  const allSlices = allManualSlices.value;
  if (index < 0 || index >= allSlices.length) return;

  const targetSlice = allSlices[index];
  const imageIndex = targetSlice.imageIndex;

  // Remove from the corresponding image's slices
  if (imageIndex === currentManualImageIndex.value) {
    // Current image - remove from slices.value
    const sliceIndex = slices.value.findIndex(s => s.id === targetSlice.id);
    if (sliceIndex !== -1) {
      URL.revokeObjectURL(slices.value[sliceIndex].url);
      slices.value.splice(sliceIndex, 1);
    }
  } else {
    // Other image - remove from that image's recognizedSlices
    const img = manualModeImages.value[imageIndex];
    if (img && img.recognizedSlices) {
      const sliceIndex = img.recognizedSlices.findIndex(s => s.id === targetSlice.id);
      if (sliceIndex !== -1) {
        URL.revokeObjectURL(img.recognizedSlices[sliceIndex].url);
        img.recognizedSlices.splice(sliceIndex, 1);
      }
    }
  }
};

// Clear all slices
const clearAllSlices = () => {
  ElMessageBox.confirm(
    '确定要清除所有切片吗？这将删除已切好的所有图片区域。',
    '确认清除',
    {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    }
  ).then(() => {
    // Clear current image slices
    slices.value = [];
    tempRegions.value = [];

    // Clear all images' slices
    manualModeImages.value.forEach(img => {
      img.regions = [];
      img.recognizedSlices = [];
    });

    ElMessage.success('已清除所有切片');
  }).catch(() => {
    // User cancelled
  });
};

// Check if a slice is currently being recognized
const isSliceRecognizing = (index: number) => {
  return recognitionProgress.value.recognizingIndex === index;
};

// Check if a slice has been recognized
const isSliceRecognized = (index: number) => {
  return recognitionProgress.value.currentIndex > index;
};

// Question drag handlers
const handleQuestionDragStart = (index: number) => {
  draggingQuestionIndex.value = index;
};

const handleQuestionDragOver = (e: DragEvent, index: number) => {
  e.preventDefault();
  if (draggingQuestionIndex.value === null || draggingQuestionIndex.value === index) return;

  // Swap elements
  const draggedItem = questions.value[draggingQuestionIndex.value];
  questions.value.splice(draggingQuestionIndex.value, 1);
  questions.value.splice(index, 0, draggedItem);

  draggingQuestionIndex.value = index;
};

const handleQuestionDragEnd = () => {
  draggingQuestionIndex.value = null;
  // Update question numbers after drag
  questions.value.forEach((q, idx) => {
    q.number = idx + 1;
    // Auto-update question type based on number
    if (!q.isPlaceholder && !q.isRecognizing) {
      q.type = getQuestionTypeByNumber(q.number);
    }
  });
};

const handleQuestionDrop = (e: DragEvent) => {
  e.preventDefault();
};

// Clear all questions
const clearAllQuestions = () => {
  if (questions.value.length === 0) return;

  ElMessageBox.confirm(
    `确定要清空所有 ${questions.value.length} 道题目吗？`,
    '清空确认',
    {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    }
  ).then(() => {
    questions.value = [];
    ElMessage.success('已清空所有题目');
  }).catch(() => {
    // User cancelled
  });
};

const saveExam = async () => {
  if (!examName.value) return ElMessage.warning('请输入试卷名称');
  if (questions.value.length === 0) return ElMessage.warning('请先添加题目');

  // 检查是否有识别失败的题目（content为空或recognitionFailed为true）
  const failedQuestions = questions.value.filter(q =>
    !q.content || q.recognitionFailed === true || q.isPlaceholder === true
  );

  if (failedQuestions.length > 0) {
    ElMessage.error(`有 ${failedQuestions.length} 道题目识别失败或未完成，请处理后再保存试卷`);
    return;
  }

  saving.value = true;
  try {
    // 移除 originalImageUrl 和其他临时字段，防止 Payload Too Large
    const cleanedQuestions = questions.value.map(({
      originalImageUrl,
      sliceImageIndex,
      sliceOriginalIndex,
      isPlaceholder,
      isRecognizing,
      recognitionFailed,
      ...rest
    }) => rest);

    const data = {
      name: examName.value,
      subject: examSubject.value,
      grade: examGrade.value,
      examDate: examDate.value || new Date().toISOString(),
      questions: cleanedQuestions,
      totalScore: questions.value.reduce((sum: number, q: any) => sum + (q.maxScore || 0), 0),
    };

    if (examId.value) {
      await axios.put(`/api/exams/${examId.value}`, data);
    } else {
      const res = await axios.post('/api/exams', data);
      examId.value = res.data._id;
    }
    ElMessage.success('试卷保存成功');
    router.push({ name: 'Exams' });
  } catch (error) {
    ElMessage.error('保存失败');
  } finally {
    saving.value = false;
  }
};

const getTypeLabel = (type: string) => {
  const labels: any = { choice: '单选题', multiple_choice: '多选题', fill: '填空题', essay: '解答题' };
  return labels[type] || type;
};

// --- Unified Region Editor Dialog Functions ---
/**
 * Open the unified region editor dialog (supports both previewOnly and editable modes)
 */
const openRegionEditorDialog = (mode: 'previewOnly' | 'editable', imageUrl: string) => {
  if (!imageUrl) {
    ElMessage.warning('请先上传图片');
    return;
  }

  regionEditorMode.value = mode;
  regionEditorImageUrl.value = imageUrl;

  // For manual mode, use current image for preview
  editorImages.value = manualModeImages.value.map(img => img.url);
  editorImageIndex.value = currentManualImageIndex.value;

  // Sync regions for the selected image
  syncRegionsForImage(imageUrl);

  regionEditorDialogVisible.value = true;
};

/**
 * Handle editor image change (from dialog arrow keys)
 */
const handleEditorImageChange = async (index: number) => {
  editorImageIndex.value = index;
  const newImageUrl = editorImages.value[index];
  if (newImageUrl) {
    regionEditorImageUrl.value = newImageUrl;
    await syncRegionsForImage(newImageUrl);
  }
};

/**
 * Sync regions for a specific image URL
 * Converts questions to editable regions for the dialog
 */
const syncRegionsForImage = async (imageUrl: string) => {
  console.log('[syncRegionsForImage] Starting sync for URL:', imageUrl);
  console.log('[syncRegionsForImage] Total questions:', questions.value.length);
  console.log('[syncRegionsForImage] Questions with originalImageUrl:', questions.value.map(q => ({ id: q.id, hasOriginal: !!q.originalImageUrl, url: q.originalImageUrl?.substring(0, 50) + '...' })));

  const img = await ImageKit.loadImage(imageUrl);
  const { naturalWidth, naturalHeight } = img;

  const imageQuestions = questions.value.filter(q => q.originalImageUrl === imageUrl);
  console.log('[syncRegionsForImage] Filtered questions for this image:', imageQuestions.length);

  const mappedRegions = imageQuestions
    .map(q => CoordinateUtils.questionToEditableRegion(q, naturalWidth, naturalHeight));

  console.log('[syncRegionsForImage] Mapped regions (before filter):', mappedRegions);

  editableRegions.value = mappedRegions.filter((r): r is EditableRegion => r !== null);
  console.log('[syncRegionsForImage] Final editableRegions:', editableRegions.value.length);

  // 如果没有区域，提示用户
  if (editableRegions.value.length === 0) {
    console.warn('[syncRegionsForImage] No regions found! This is normal if you haven\'t recognized any questions yet.');
    ElMessage.info('当前图片暂无识别区域，请先进行"开始切题"和"开始识别"');
  }

  // 不要自动清空选中状态，让用户手动选择区域（修复扩展按钮不显示的问题）
  // selectedRegionIds.value = [];
};

/**
 * Handle regions update from the unified dialog
 * This is a wrapper that calls the existing onRegionsUpdate function
 */
const handleRegionsUpdateFromDialog = (regions: EditableRegion[]) => {
  // Call the existing onRegionsUpdate function
  onRegionsUpdate(regions);
};

/**
 * Handle single region update from the dialog
 */
const handleRegionUpdate = (region: EditableRegion) => {
  onRegionUpdate(region);
};

/**
 * Handle dialog confirm - apply regions and show success message
 */
const handleRegionEditorConfirm = (regions: EditableRegion[]) => {
  applyRegionsToQuestions(regions, regionEditorImageUrl.value);
  ElMessage.success('区域调整已保存');
};

/**
 * Apply region changes to questions
 * Updates cropped images and metadata based on region changes
 */
const applyRegionsToQuestions = async (regions: EditableRegion[], imageUrl: string) => {
  const img = await ImageKit.loadImage(imageUrl);
  const { naturalWidth, naturalHeight } = img;

  for (const region of regions) {
    const question = questions.value.find(q => q.id === region.id);
    if (question) {
      const bboxPoints = CoordinateUtils.editableRegionToBBoxPoints(region, naturalWidth, naturalHeight);
      const croppedBlob = await ImageKit.cropByBBoxPoints(imageUrl, bboxPoints, 15);
      const croppedUrl = URL.createObjectURL(croppedBlob);

      question.imageUrl = croppedUrl;
      question.bboxPoints = bboxPoints;
      question.isEdited = true;

      // Update question number and type from metadata
      if (region.metadata) {
        if (region.metadata.questionNumber !== undefined) {
          question.number = region.metadata.questionNumber;
        }
        if (region.metadata.originalType) {
          question.type = region.metadata.originalType;
        }
      }
    }
  }

  // Mark deleted questions as invalid
  const regionIds = new Set(regions.map(r => r.id));
  questions.value.forEach(q => {
    if (q.originalImageUrl === imageUrl && !regionIds.has(q.id)) {
      q.validationStatus = 'invalid';
      q.confirmed = false;
    }
  });
};

// --- Single Question Image Preview Dialog Functions ---
/**
 * Open single question image preview dialog
 * Shows only the cropped image for the selected question
 */
const openQuestionImagePreview = (question: any) => {
  previewingQuestionImageUrl.value = question.imageUrl;
  previewingQuestionNumber.value = question.number;
  previewingQuestionType.value = question.type;
  questionImagePreviewVisible.value = true;
};

/**
 * Handle batch type change
 */
const handleBatchTypeChange = (payload: { ids: string[]; newType: string }) => {
  for (const id of payload.ids) {
    const question = questions.value.find(q => q.id === id);
    if (question) {
      // Add edit history
      if (!question.editHistory) question.editHistory = [];
      question.editHistory.push({
        timestamp: Date.now(),
        action: 'type',
        oldValue: question.type,
        newValue: payload.newType,
        description: `修改题目类型: ${getTypeLabel(question.type)} → ${getTypeLabel(payload.newType)}`,
      });

      question.type = payload.newType;
      question.isEdited = true;
    }
  }
};

/**
 * Handle question number change - trigger auto-sort
 */
const onQuestionNumberChange = (question: any) => {
  // Mark as edited
  question.isEdited = true;

  // Add edit history
  if (!question.editHistory) question.editHistory = [];
  question.editHistory.push({
    timestamp: Date.now(),
    action: 'number',
    oldValue: question.number,
    newValue: question.number,
    description: `修改题号: ${question.number}`,
  });

  // Auto-sort questions by number
  questions.value.sort((a, b) => (a.number || 0) - (b.number || 0));

  // Renumber all questions to ensure sequential order
  questions.value.forEach((q, idx) => {
    q.number = idx + 1;
  });

  ElMessage.success('题号已更新，题目已重新排序');
};

/**
 * Handle question type change from inline select
 */
const onQuestionTypeChange = (question: any) => {
  // Mark as edited
  question.isEdited = true;

  // Add edit history
  if (!question.editHistory) question.editHistory = [];
  question.editHistory.push({
    timestamp: Date.now(),
    action: 'type',
    oldValue: question.type,
    newValue: question.type,
    description: `修改题目类型: ${getTypeLabel(question.type)}`,
  });

  ElMessage.success(`第 ${question.number} 题已修改为 ${getTypeLabel(question.type)}`);
};

/**
 * QuestionRegionEditor handlers
 */
// Sync regions with questions
const syncEditableRegions = () => {
  if (questions.value.length === 0) {
    editableRegions.value = [];
    return;
  }

  // Use current image for dimension calculation
  const imageUrl = regionEditorImageUrl.value || currentImage.value;
  if (!imageUrl) {
    editableRegions.value = [];
    return;
  }

  const mappedRegions = questions.value.map((q, index) => {
    const region = CoordinateUtils.questionToEditableRegion(
      {
        id: q.id || `q_${index}`,
        bboxPoints: q.bboxPoints,
        bbox: q.bbox,
        number: q.number,
      },
      getImageDimensions(imageUrl).width,
      getImageDimensions(imageUrl).height
    );
    if (region) {
      // Add question-specific properties
      (region as any).number = q.number;
      (region as any).imageUrl = q.imageUrl;
      (region as any).content = q.content;
      (region as any).confirmed = q.confirmed;
      (region as any).isEdited = q.isEdited;
      // Sync metadata
      if (!region.metadata) region.metadata = {};
      region.metadata.questionNumber = q.number;
      region.metadata.originalType = q.type;
    }
    return region;
  });

  editableRegions.value = mappedRegions.filter((r): r is EditableRegion => r !== null);
};

// Get image dimensions helper
const getImageDimensions = (imageUrl: string): { width: number; height: number } => {
  // This is a simplified version - in production, you'd cache these dimensions
  // For now, return a reasonable default that will be updated when image loads
  return { width: 1000, height: 1400 };
};

// Region selection handler
const onRegionSelect = (ids: string[]) => {
  selectedRegionIds.value = ids;
};

// Region add handler
const onRegionAdd = (region: EditableRegion) => {
  editableRegions.value.push(region);
  // Also add to questions
  const newQuestion = {
    id: region.id,
    number: region.metadata?.questionNumber || questions.value.length + 1,
    type: region.metadata?.originalType || 'choice',
    content: '',
    imageUrl: currentEditorImageUrl.value,
    confirmed: true,
    isEdited: true,
    bboxPoints: region.points,
    normalizedBox: region.normalizedBox,
  };
  questions.value.push(newQuestion);
  ElMessage.success('已添加新区域');
};

// Region delete handler
const onRegionDelete = (id: string) => {
  editableRegions.value = editableRegions.value.filter(r => r.id !== id);
  // Also remove from questions
  const index = questions.value.findIndex(q => q.id === id);
  if (index >= 0) {
    questions.value.splice(index, 1);
  }
  ElMessage.success('已删除区域');
};

// Region update handler
const onRegionUpdate = (region: EditableRegion) => {
  const index = editableRegions.value.findIndex(r => r.id === region.id);
  if (index >= 0) {
    editableRegions.value[index] = region;
    // Also update corresponding question
    const qIndex = questions.value.findIndex(q => q.id === region.id);
    if (qIndex >= 0) {
      const q = questions.value[qIndex];
      q.bboxPoints = region.points;
      q.normalizedBox = region.normalizedBox;
      const newQuestionNumber = region.metadata?.questionNumber || q.number;
      q.number = newQuestionNumber;
      q.type = getQuestionTypeByNumber(newQuestionNumber); // Use question number-based type, ignore backend
      q.isEdited = true;
    }
  }
};

// Regions bulk update handler
const onRegionsUpdate = (regions: EditableRegion[]) => {
  editableRegions.value = regions;
};

// Question number update handler
const onQuestionNumberUpdate = (region: EditableRegion, value: number) => {
  const question = questions.value.find(q => q.id === region.id);
  if (question) {
    const oldNumber = question.number;
    question.number = value;
    question.type = getQuestionTypeByNumber(value); // Auto-update type based on new question number
    question.isEdited = true;
    // Add edit history
    if (!question.editHistory) question.editHistory = [];
    question.editHistory.push({
      timestamp: Date.now(),
      action: 'number',
      oldValue: oldNumber,
      newValue: value,
      description: `修改题号: ${value}，题型自动更新为 ${getTypeLabel(question.type)}`,
    });
    // Auto-sort questions
    questions.value.sort((a, b) => (a.number || 0) - (b.number || 0));
    questions.value.forEach((q, idx) => { q.number = idx + 1; });
    ElMessage.success('题号已更新，题型已自动调整');
  }
};

// Question type update handler
const onQuestionTypeUpdate = (region: EditableRegion, value: string) => {
  const question = questions.value.find(q => q.id === region.id);
  if (question) {
    const oldType = question.type;
    question.type = value;
    question.isEdited = true;
    // Add edit history
    if (!question.editHistory) question.editHistory = [];
    question.editHistory.push({
      timestamp: Date.now(),
      action: 'type',
      oldValue: oldType,
      newValue: value,
      description: `修改题目类型: ${getTypeLabel(value)}`,
    });
    ElMessage.success(`第 ${question.number} 题已修改为 ${getTypeLabel(value)}`);
  }
};

// Watch for questions changes to sync editable regions
watch(() => questions.value, () => {
  syncEditableRegions();
}, { deep: true });

// Watch tempRegions changes to sync with current manual mode image
watch(() => tempRegions.value, (newRegions) => {
  if (manualModeImages.value.length > 0 && currentManualImageIndex.value >= 0) {
    manualModeImages.value[currentManualImageIndex.value].regions = [...newRegions];
  }
}, { deep: true });

// Watch slices changes to sync with current manual mode image
watch(() => slices.value, (newSlices) => {
  if (manualModeImages.value.length > 0 && currentManualImageIndex.value >= 0) {
    manualModeImages.value[currentManualImageIndex.value].recognizedSlices = [...newSlices];
  }
}, { deep: true });

const handleKeydown = (e: KeyboardEvent) => {
  if (slicingDialogVisible.value && e.key === 'Enter') {
    // confirmSlices(); // Optional: bind enter to confirm
  }
  // ESC key cancels extension mode
  if (e.key === 'Escape' && smartBoardExtensionMode.value.isActive) {
    handleSmartBoardExtensionCancel();
  }
};

onMounted(() => window.addEventListener('keydown', handleKeydown));
onUnmounted(() => window.removeEventListener('keydown', handleKeydown));
</script>


<style scoped>
.upload-demo :deep(.el-upload) {
  width: 100%;
}

.upload-demo :deep(.el-upload-dragger) {
  width: 100%;
  min-height: 200px;
}
</style>
