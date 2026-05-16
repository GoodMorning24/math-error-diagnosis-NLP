<template>
  <div class="p-6">
    <h1 class="text-2xl font-bold mb-6">试卷管理</h1>
    <el-card>
      <div class="flex justify-between items-center mb-4">
        <div class="flex gap-3">
          <el-button type="success" @click="goToImageCreate">
            <el-icon class="mr-1"><Picture /></el-icon>
            图片创建题目
          </el-button>
          <el-button type="success" @click="openAIDialog">
            <el-icon class="mr-1"><MagicStick /></el-icon>
            AI图片建卷
          </el-button>
        </div>
      </div>
      <el-table :data="exams" style="width: 100%" border stripe>
        <el-table-column
          prop="name"
          label="试卷名称"
          min-width="200"
          show-overflow-tooltip
        />
        <el-table-column prop="subject" label="科目" width="100">
          <template #default="{ row }">
            <el-tag size="small">{{ row.subject }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="grade" label="年级" width="120" />
        <el-table-column prop="examDate" label="考试时间" width="120">
          <template #default="{ row }">
            <span v-if="row.examDate">{{ formatDate(row.examDate) }}</span>
            <el-tag v-else size="small" type="warning">未设置</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="totalScore" label="总分" width="100" />
        <el-table-column label="题目数量" width="100">
          <template #default="{ row }">
            {{ row.questionCount ?? row.questions?.length ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column
          prop="remark"
          label="备注"
          min-width="150"
          show-overflow-tooltip
        />
        <el-table-column label="操作" width="380" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="success" plain @click="previewExam(row)"
              >预览</el-button
            >
            <el-button size="small" type="primary" plain @click="viewExam(row)"
              >查看</el-button
            >
            <el-button size="small" type="warning" plain @click="goToTemplate(row)"
              ><el-icon class="mr-1"><Grid /></el-icon>模板</el-button
            >
            <el-button size="small" type="info" plain @click="viewAnalysis(row)"
              >分析报告</el-button
            >
            <el-button size="small" type="danger" plain @click="deleteExam(row)"
              >删除</el-button
            >
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="uploadDialog" title="上传题目图片" width="500px">
      <el-upload
        class="upload-demo"
        drag
        action="/api/exams/upload"
        :data="{ examId: previewData?._id }"
        :on-success="handleUploadSuccess"
        :on-error="handleUploadError"
        :before-upload="beforeUpload"
        accept=".pdf,.docx,image/*"
      >
        <el-icon class="el-icon--upload"><upload-filled /></el-icon>
        <div class="el-upload__text">将文件拖到此处，或<em>点击上传</em></div>
        <template #tip>
          <div class="el-upload__tip">支持 PDF、Word (.docx) 或图片格式</div>
        </template>
      </el-upload>
    </el-dialog>

    <!-- 图片切题 Dialog -->
    <el-dialog
      v-model="slicingDialog"
      title="图片切题"
      fullscreen
      destroy-on-close
      @opened="initCropper"
    >
      <div class="flex h-[calc(100vh-100px)]">
        <!-- Main Cropper Area -->
        <div class="flex-1 bg-gray-200 p-8 overflow-y-auto relative">
          <!-- Floating Toolbar -->
          <div
            class="absolute top-10 left-1/2 -translate-x-1/2 z-10 bg-white/90 backdrop-blur shadow-lg rounded-full px-6 py-2 flex items-center space-x-4 border border-gray-200"
          >
            <el-tooltip content="放大" placement="top">
              <el-button circle @click="cropperInstance?.zoom(0.1)"
                ><el-icon><ZoomIn /></el-icon
              ></el-button>
            </el-tooltip>
            <el-tooltip content="缩小" placement="top">
              <el-button circle @click="cropperInstance?.zoom(-0.1)"
                ><el-icon><ZoomOut /></el-icon
              ></el-button>
            </el-tooltip>
            <el-tooltip content="重置" placement="top">
              <el-button circle @click="resetCropper"
                ><el-icon><RefreshRight /></el-icon
              ></el-button>
            </el-tooltip>
            <div class="w-px h-6 bg-gray-300 mx-2"></div>
            <el-tooltip content="向左旋转" placement="top">
              <el-button circle @click="cropperInstance?.rotate(-90)"
                ><el-icon><RefreshLeft /></el-icon
              ></el-button>
            </el-tooltip>
            <el-tooltip content="向右旋转" placement="top">
              <el-button circle @click="cropperInstance?.rotate(90)"
                ><el-icon><RefreshRight /></el-icon
              ></el-button>
            </el-tooltip>
          </div>

          <div class="max-w-4xl mx-auto shadow-2xl bg-white mt-12">
            <img
              ref="imageRef"
              :src="currentSlicingImage"
              class="block max-w-full"
            />
          </div>
        </div>

        <!-- Sidebar -->
        <div class="w-80 bg-white border-l p-4 flex flex-col">
          <div class="mb-4">
            <div class="text-sm font-bold text-gray-700 mb-2">识别方式</div>
             <el-radio-group v-model="recognitionTool" size="small" class="w-full flex">
              <el-radio-button label="standard" class="flex-1">标准识别</el-radio-button>
              <el-radio-button label="intelligent_agent" class="flex-1">智能体解题</el-radio-button>
            </el-radio-group>
          </div>

          <div class="mb-4 space-y-2">
            <el-button type="primary" class="w-full" @click="addSlice"
              >添加切片 (题目)
              <span class="text-xs ml-2 opacity-80">(Enter)</span></el-button
            >
            <el-button
              type="success"
              class="w-full"
              @click="processSlices"
              :loading="processingSlices"
              :disabled="slices.length === 0"
            >
              开始识别 ({{ slices.length }})
            </el-button>
          </div>

          <div class="flex-1 overflow-y-auto space-y-4">
            <div
              v-for="(slice, index) in slices"
              :key="index"
              class="border p-2 rounded relative group hover:shadow-md transition-shadow"
            >
              <el-image
                :src="slice.url"
                class="w-full h-auto mb-2 border cursor-zoom-in"
                :preview-src-list="slices.map((s) => s.url)"
                :initial-index="index"
                fit="contain"
                preview-teleported
                :z-index="9999"
                hide-on-click-modal
              />
              <div class="flex justify-between items-center">
                <span class="text-sm font-bold text-gray-700"
                  >题目 {{ index + 1 }}</span
                >
                <el-button
                  size="small"
                  type="danger"
                  circle
                  @click="removeSlice(index)"
                >
                  <el-icon><Close /></el-icon>
                </el-button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </el-dialog>

    <!-- 识别结果预览 -->
    <el-dialog v-model="previewDialog" title="识别结果预览" fullscreen>
      <div v-if="previewData" class="h-full flex flex-col">
        <div class="flex justify-between items-center mb-4">
          <div class="flex items-center space-x-4">
            <el-input
              v-model="previewData.name"
              placeholder="试卷名称"
              style="width: 300px"
            />
            <el-select
              v-model="previewData.subject"
              placeholder="科目"
              style="width: 120px"
            >
              <el-option label="数学" value="数学" />
              <el-option label="语文" value="语文" />
              <el-option label="英语" value="英语" />
            </el-select>
            <el-select
              v-model="previewData.grade"
              placeholder="年级"
              style="width: 120px"
            >
              <el-option label="高一" value="高一" />
              <el-option label="高二" value="高二" />
              <el-option label="高三" value="高三" />
            </el-select>
            <el-date-picker
              v-model="previewData.examDate"
              type="date"
              placeholder="考试时间"
              style="width: 150px"
              value-format="YYYY-MM-DD"
            />
            <el-input
              v-model="previewData.remark"
              placeholder="AI 效果备注"
              style="width: 200px"
            />
            <div class="text-gray-600">总分: {{ calculateTotalScore() }}</div>
          </div>
          <div class="space-x-2">
            <el-button type="primary" plain @click="openAddQuestionsDialog">
              <el-icon class="mr-1"><Plus /></el-icon>添加题目
            </el-button>
            <el-button
              @click="generateAnswers"
              type="warning"
              plain
              :loading="generatingAnswers"
            >
              AI 生成答案
            </el-button>
            <el-button @click="exportMarkdown">导出 MD</el-button>
            <el-button @click="goToPreview">预览</el-button>
            <el-button type="success" @click="saveExam">确认并保存</el-button>
          </div>
        </div>
        <el-table
          :data="previewData.questions"
          border
          height="calc(100vh - 200px)"
        >
          <el-table-column label="原图" width="120">
            <template #default="{ row }">
              <el-image
                v-if="row.imageUrl"
                :src="formatImageUrl(row.imageUrl)"
                :preview-src-list="[formatImageUrl(row.imageUrl)]"
                fit="contain"
                preview-teleported
                :z-index="9999"
                class="w-20 h-20 rounded border cursor-pointer hover:shadow-md transition-shadow"
              />
              <span v-else class="text-gray-400">无图</span>
            </template>
          </el-table-column>
          <el-table-column prop="number" label="题号" width="80">
            <template #default="{ row }">
              <el-input-number
                v-model="row.number"
                :controls="false"
                style="width: 60px"
              />
            </template>
          </el-table-column>
          <el-table-column prop="type" label="类型" width="150">
            <template #default="{ row }">
              <el-select v-model="row.type">
                <el-option label="单选题" value="choice" />
                <el-option label="多选题" value="multiple_choice" />
                <el-option label="填空题" value="fill" />
                <el-option label="解答题" value="essay" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column prop="content" label="题目内容" min-width="400">
            <template #default="{ row }">
              <el-input v-model="row.content" type="textarea" autosize />
            </template>
          </el-table-column>
          <el-table-column prop="maxScore" label="分值" width="150">
            <template #default="{ row }">
              <el-input
                v-model.number="row.maxScore"
                type="number"
                placeholder="分值"
                style="min-width: 100px"
              >
                <template #append>分</template>
              </el-input>
            </template>
          </el-table-column>
          <el-table-column label="难度" width="150">
            <template #default="{ row }">
              <el-rate v-model="row.difficulty" :max="5" />
            </template>
          </el-table-column>
          <el-table-column label="知识点" min-width="250">
            <template #default="{ row }">
              <div class="flex flex-col gap-2">
                <el-select
                  v-model="row.knowledgePoints"
                  multiple
                  placeholder="选择知识点"
                  style="width: 100%"
                  collapse-tags
                  collapse-tags-indicator
                >
                  <el-option
                    v-for="kp in allKnowledgePoints"
                    :key="kp._id"
                    :label="kp.name"
                    :value="kp._id"
                  />
                </el-select>
                <el-button 
                  size="small" 
                  type="primary" 
                  link 
                  @click="tagAI(row)" 
                  :loading="row.tagging"
                >
                  <el-icon class="mr-1"><MagicStick /></el-icon> AI 自动标注
                </el-button>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="remark" label="备注" width="150">
            <template #default="{ row }">
              <el-input v-model="row.remark" placeholder="备注" />
            </template>
          </el-table-column>
          <el-table-column
            prop="standardAnswer"
            label="标准答案"
            min-width="200"
          >
            <template #default="{ row }">
              <div class="flex items-center space-x-2">
                <el-icon v-if="row.standardAnswer" color="#67C23A" size="20"
                  ><CircleCheck
                /></el-icon>
                <el-icon v-else color="#F56C6C" size="20"><Warning /></el-icon>

                <!-- Choice: Simple Input -->
                <el-input
                  v-if="row.type === 'choice' || row.type === 'multiple_choice'"
                  v-model="row.standardAnswer"
                  placeholder="如 A"
                  style="width: 100px"
                />

                <!-- Fill/Essay: Preview + Edit Button -->
                <div
                  v-else
                  class="flex-1 border rounded px-2 py-1 h-8 overflow-hidden text-sm bg-gray-50 cursor-pointer hover:bg-gray-100 flex items-center justify-between group"
                  @click="openAnswerEditor(row)"
                >
                  <div class="truncate max-w-[180px]">
                    <MathRenderer
                      :formula="row.standardAnswer || '点击编辑'"
                      :inline="true"
                    />
                  </div>
                  <el-icon
                    class="opacity-0 group-hover:opacity-100 text-blue-500"
                    ><Edit
                  /></el-icon>
                </div>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="AI 统计" min-width="250">
            <template #default="{ row }">
              <div
                v-if="row.aiStats && row.aiStats.length > 0"
                class="text-xs space-y-2"
              >
                <!-- Consensus Badge -->
                <div
                  class="flex items-center space-x-2 bg-blue-50 p-2 rounded border border-blue-100"
                >
                  <span class="font-bold text-blue-700">AI 共识:</span>
                  <span class="font-mono text-lg font-bold text-blue-600">{{
                    row.aiConsensus || "?"
                  }}</span>
                  <el-tag
                    size="small"
                    :type="row.aiAgreement >= 0.6 ? 'success' : 'warning'"
                  >
                    {{ (row.aiAgreement * 100).toFixed(0) }}% 一致
                  </el-tag>
                </div>

                <!-- Individual Model Results (Annotation Style) -->
                <div class="space-y-1 max-h-32 overflow-y-auto pr-1">
                  <div
                    v-for="(stat, idx) in row.aiStats"
                    :key="idx"
                    class="flex flex-col bg-gray-50 p-2 rounded border border-gray-200 relative hover:shadow-sm transition-shadow"
                  >
                    <div class="flex justify-between items-center mb-1">
                      <span
                        class="font-bold text-gray-500 transform scale-90 origin-left"
                        >{{ stat.provider }}</span
                      >
                      <span
                        class="font-mono font-bold"
                        :class="
                          stat.answer === row.aiConsensus
                            ? 'text-green-600'
                            : 'text-gray-600'
                        "
                      >
                        {{ stat.answer }}
                      </span>
                    </div>
                    <!-- Tooltip for reasoning to save space -->
                    <el-tooltip
                      effect="light"
                      placement="left"
                      :content="stat.reasoning"
                      :raw-content="false"
                      popper-class="max-w-xs"
                    >
                      <div
                        class="text-gray-400 truncate cursor-help transform scale-90 origin-left"
                      >
                        {{ stat.reasoning || "无解析" }}
                      </div>
                    </el-tooltip>
                  </div>
                </div>
              </div>
              <div v-else class="text-gray-300 text-center italic text-xs py-4">
                暂无数据
              </div>
            </template>
          </el-table-column>

          <el-table-column label="操作" width="180" fixed="right">
            <template #default="{ $index, row }">
              <div class="flex space-x-2 justify-center">
                <el-tooltip content="重新识别题目" placement="top">
                  <el-button
                    size="small"
                    circle
                    type="warning"
                    plain
                    :loading="row.recognizing"
                    @click="reRecognizeQuestion(row)"
                  >
                    <el-icon v-if="!row.recognizing"><Search /></el-icon>
                  </el-button>
                </el-tooltip>
                <el-tooltip content="重新生成答案" placement="top">
                  <el-button
                    size="small"
                    circle
                    type="primary"
                    plain
                    :loading="row.generating"
                    @click="regenerateSingleAnswer(row)"
                  >
                    <el-icon v-if="!row.generating"><Refresh /></el-icon>
                  </el-button>
                </el-tooltip>
                <el-tooltip content="同步到原子题库" placement="top">
                  <el-button
                    size="small"
                    circle
                    type="info"
                    plain
                    @click="syncToBank(row)"
                  >
                    <el-icon><FolderChecked /></el-icon>
                  </el-button>
                </el-tooltip>
                <el-tooltip content="删除题目" placement="top">
                  <el-button
                    size="small"
                    circle
                    type="danger"
                    plain
                    @click="removeQuestion($index)"
                  >
                    <el-icon><Close /></el-icon>
                  </el-button>
                </el-tooltip>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-dialog>

    <!-- AI图片建卷 Dialog -->
    <el-dialog
      v-model="showAIDialog"
      title="AI图片建卷"
      :width="aiShowAnswerEntry ? '900px' : '600px'"
      :close-on-click-modal="aiStep !== 'progress'"
      :close-on-press-escape="aiStep !== 'progress'"
      :show-close="aiStep !== 'progress'"
      @closed="onAIDialogClosed"
    >
      <!-- 状态1: 输入表单 -->
      <div v-if="aiStep === 'input'" class="space-y-4">
        <el-upload
          ref="aiUploadRef"
          action=""
          :auto-upload="false"
          list-type="picture-card"
          :limit="1"
          accept="image/*"
          drag
          :on-change="onAIImageChange"
          class="flex justify-center"
        >
          <el-icon class="text-3xl"><Plus /></el-icon>
        </el-upload>
        <el-input v-model="aiForm.name" placeholder="试卷名称（必填）" />
        <div class="flex gap-3">
          <el-select v-model="aiForm.subject" placeholder="科目" style="width: 50%">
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
          <el-select v-model="aiForm.grade" placeholder="年级" style="width: 50%">
            <el-option label="高一" value="高一" />
            <el-option label="高二" value="高二" />
            <el-option label="高三" value="高三" />
          </el-select>
        </div>
      </div>

      <!-- 状态2: 模拟进度 -->
      <div v-else-if="aiStep === 'progress'" class="py-8">
        <el-steps :active="aiStepIndex" align-center>
          <el-step title="上传图片" :status="stepStatus(0)" />
          <el-step title="识别题目" :status="stepStatus(1)" />
          <el-step title="AI解题" :status="stepStatus(2)" />
          <el-step title="保存试卷" :status="stepStatus(3)" />
        </el-steps>
        <div class="text-center mt-8 text-gray-500">
          <el-icon class="is-loading text-2xl"><Loading /></el-icon>
          <p class="mt-2">预计剩余时间：{{ aiRemainTime }}</p>
        </div>
      </div>

      <!-- 状态3: 结果 - 成功 -->
      <div v-else-if="aiStep === 'result' && aiResult" class="py-4">

        <!-- 答案录入视图 -->
        <div v-if="aiShowAnswerEntry">
          <!-- 学生选择 -->
          <div class="mb-4">
            <span class="text-sm font-medium text-gray-700 mr-2">选择学生：</span>
            <el-select
              v-model="aiSelectedStudentId"
              placeholder="搜索并选择学生"
              filterable
              :loading="studentsLoading"
              style="width: 280px"
              @change="(val: string) => {
                const s = students.find((st: any) => st._id === val);
                aiSelectedStudentName = s ? s.name : '';
              }"
            >
              <el-option
                v-for="s in students"
                :key="s._id"
                :label="`${s.name} (${s.studentNumber || s._id})`"
                :value="s._id"
              />
            </el-select>
          </div>

          <!-- 题目列表 -->
          <el-table :data="aiQuestions" border stripe max-height="400px">
            <el-table-column label="题号" width="70" align="center">
              <template #default="{ row }">
                <el-tag size="small" type="info">{{ row.number }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="题目内容" min-width="300">
              <template #default="{ row }">
                <div class="text-sm">
                  <MathRenderer :formula="row.content" />
                </div>
                <div v-if="row.options?.length" class="text-xs text-gray-500 mt-1">
                  <span v-for="(opt, oi) in row.options" :key="oi" class="mr-3">
                    {{ String.fromCharCode(65 + oi) }}. {{ opt }}
                  </span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="答案状态" width="140" align="center">
              <template #default="{ row }">
                <el-button
                  v-if="!studentAnswersMap[row.number]"
                  type="warning"
                  size="small"
                  @click="openAnswerDialog(row)"
                >
                  未录入
                  <el-icon class="ml-1"><ArrowRight /></el-icon>
                </el-button>
                <el-tag v-else type="success" size="large">
                  <el-icon class="mr-1"><Check /></el-icon>
                  已录入 ({{ studentAnswersMap[row.number] }})
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </div>

        <!-- 原有成功结果 -->
        <el-result v-else status="success" title="建卷完成">
          <template #sub-title>
            <div class="text-base">
              试卷：{{ aiResult.name }}&nbsp;&nbsp;&nbsp;
              题目数：{{ aiResult.questionCount }}题&nbsp;&nbsp;&nbsp;
              总分：{{ aiResult.totalScore }}分
            </div>
          </template>
          <template #extra>
            <div class="text-left bg-gray-50 p-4 rounded-lg mt-4">
              <p class="font-bold text-gray-700 mb-2">下一步流程：</p>
              <div class="space-y-1 text-sm text-gray-600">
                <p>① 建卷 ✅（已完成）</p>
                <p>② 设置答题卡 → 定义每道题在答题卡上的坐标区域</p>
                <p>③ 识别答题卡 → 学生做完卷子拍照上传，AI识别填涂/书写</p>
                <p>④ 智能判题 → 对比标准答案（三模型共识），标记对错</p>
                <p>⑤ 错因分析 → Python LangGraph 诊断错因</p>
              </div>
            </div>
          </template>
        </el-result>
      </div>

      <!-- 状态3: 结果 - 失败 -->
      <div v-else-if="aiStep === 'result' && !aiResult" class="py-4">
        <el-result status="error" title="建卷失败" :sub-title="aiError" />
      </div>

      <template #footer>
        <!-- input footer -->
        <div v-if="aiStep === 'input'">
          <el-button @click="showAIDialog = false">取消</el-button>
          <el-button type="primary" @click="handleStartCreate" :loading="aiLoading">
            开始建卷
          </el-button>
        </div>
        <!-- answer-entry footer -->
        <div v-else-if="aiStep === 'result' && aiResult && aiShowAnswerEntry">
          <el-button @click="goBackToResult">返回</el-button>
          <el-button
            type="primary"
            :disabled="!aiSelectedStudentId"
            :loading="submitAnswersLoading"
            @click="submitAnswers"
          >
            提交并判题
          </el-button>
        </div>
        <!-- result-success footer -->
        <div v-else-if="aiStep === 'result' && aiResult">
          <el-button type="success" @click="openAnswerEntry">
            <el-icon class="mr-1"><Edit /></el-icon>
            录入学生答案
          </el-button>
          <el-button type="primary" @click="goToAITemplate">设置答题卡</el-button>
          <el-button @click="goToAIPreview">查看试卷</el-button>
          <el-button @click="showAIDialog = false">继续建卷</el-button>
        </div>
        <!-- result-error footer -->
        <div v-else-if="aiStep === 'result' && !aiResult">
          <el-button type="primary" @click="handleRetryCreate">重试</el-button>
          <el-button @click="showAIDialog = false">关闭</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- Answer Input Micro Dialog -->
    <el-dialog
      v-model="showAnswerInputDialog"
      :title="`第 ${currentAnswerQuestion?.number} 题 录入学生答案`"
      width="450px"
      :close-on-click-modal="false"
    >
      <div v-if="currentAnswerQuestion" class="space-y-4">
        <div class="bg-gray-50 p-3 rounded-lg text-sm">
          <MathRenderer :formula="currentAnswerQuestion.content" />
          <div v-if="currentAnswerQuestion.options?.length" class="text-xs text-gray-500 mt-2">
            <span v-for="(opt, oi) in currentAnswerQuestion.options" :key="oi" class="mr-4">
              {{ String.fromCharCode(65 + oi) }}. {{ opt }}
            </span>
          </div>
        </div>
        <div class="flex justify-center gap-4">
          <el-button
            v-for="opt in ['A', 'B', 'C', 'D']"
            :key="opt"
            size="large"
            type="primary"
            :plain="true"
            class="!w-20 !h-20 !text-2xl !font-bold"
            @click="selectAnswer(opt)"
          >
            {{ opt }}
          </el-button>
        </div>
      </div>
      <template #footer>
        <el-button @click="showAnswerInputDialog = false">取消</el-button>
      </template>
    </el-dialog>

    <!-- Answer Editor Dialog -->
    <el-dialog
      v-model="answerEditDialog"
      title="编辑答案"
      width="600px"
      append-to-body
    >
      <div v-if="currentEditingQuestion" class="space-y-4">
        <div>
          <div class="mb-2 font-bold text-gray-700">题目内容预览:</div>
          <div
            class="p-2 bg-gray-50 rounded border max-h-32 overflow-y-auto text-sm"
          >
            {{ currentEditingQuestion.content }}
          </div>
        </div>

        <div class="flex gap-4">
          <div class="flex-1">
            <div class="mb-2 font-bold text-gray-700">
              答案编辑 (支持 LaTeX):
            </div>
            <el-input
              v-model="currentEditingQuestion.standardAnswer"
              type="textarea"
              :rows="6"
              placeholder="输入答案，公式使用 $...$ 或 $$...$$"
            />
          </div>
          <div class="flex-1">
            <div class="mb-2 font-bold text-gray-700">实时预览:</div>
            <div
              class="p-3 bg-white border rounded min-h-[146px] flex items-center justify-center"
            >
              <MathRenderer
                :formula="currentEditingQuestion.standardAnswer || ''"
              />
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="answerEditDialog = false">关闭</el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick, watch } from "vue";
import { useRouter, useRoute } from "vue-router";
import {
  UploadFilled,
  Close,
  ZoomIn,
  ZoomOut,
  RefreshRight,
  RefreshLeft,
  Refresh,
  Edit,
  Plus,
  CircleCheck,
  Warning,
  Search,
  Loading,
  Picture,
  MagicStick,
  FolderChecked,
  Grid,
  ArrowRight,
  Check,
} from "@element-plus/icons-vue";
import { ElMessage, ElMessageBox } from "element-plus";
import axios from "axios";
import MathRenderer from "../components/MathRenderer.vue";
import Cropper from "cropperjs";

// -- State Declarations --
const uploadDialog = ref(false);
const previewDialog = ref(false);
const previewData = ref<any>(null);
const exams = ref([]);
const allKnowledgePoints = ref<any[]>([]);

const fetchKnowledgePoints = async () => {
  try {
    const res = await axios.get('/api/knowledge-points');
    allKnowledgePoints.value = res.data;
  } catch (error) {
    console.error('Failed to fetch knowledge points', error);
  }
};

const tagAI = async (row: any) => {
  if (!previewData.value?._id) {
    return ElMessage.warning('请先保存试卷或确保试卷已创建');
  }
  row.tagging = true;
  try {
    const res = await axios.post('/api/knowledge-points/tag-ai', {
      examId: previewData.value._id,
      questionNumber: row.number
    });
    // Backend returns knowledgePoints as ObjectId strings (not populated)
    row.knowledgePoints = res.data.knowledgePoints || [];
    row.difficulty = res.data.difficulty;
    ElMessage.success(`第 ${row.number} 题 AI 标注完成`);
  } catch (error) {
    ElMessage.error('AI 标注失败');
  } finally {
    row.tagging = false;
  }
};
const router = useRouter();
const route = useRoute();

// Slicing State
const slicingDialog = ref(false);
const currentSlicingImage = ref("");
const imageRef = ref<HTMLImageElement | null>(null);
const cropperInstance = ref<Cropper | null>(null);
const slices = ref<Array<{ id: number; blob: Blob; url: string }>>([]);
const processingSlices = ref(false);
const generatingAnswers = ref(false);
const recognitionTool = ref('standard');

// AI图片建卷 State
const showAIDialog = ref(false);
const aiStep = ref<'input' | 'progress' | 'result'>('input');
const aiStepIndex = ref(0);
const aiRemainTime = ref('约 3 分钟');
const aiError = ref('');
const aiLoading = ref(false);
const aiUploadRef = ref();
const aiForm = ref({
  imageBase64: '',
  imageFileName: '',
  name: '',
  subject: '数学',
  grade: '高三',
});
const aiResult = ref<{
  _id: string;
  name: string;
  questionCount: number;
  totalScore: number;
} | null>(null);
let aiStepTimer: ReturnType<typeof setTimeout> | null = null;

// 答案录入 State
const aiShowAnswerEntry = ref(false);
const aiQuestions = ref<any[]>([]);
const aiSelectedStudentId = ref('');
const aiSelectedStudentName = ref('');
const students = ref<any[]>([]);
const studentsLoading = ref(false);
const studentAnswersMap = ref<Record<number, string>>({});
const currentAnswerQuestion = ref<any>(null);
const showAnswerInputDialog = ref(false);
const submitAnswersLoading = ref(false);

const STEP_DURATIONS = [500, 120000, 240000, 30000];

// Answer Editor State
const answerEditDialog = ref(false);
const currentEditingQuestion = ref<any>(null);

// -- Helper Functions --
const formatImageUrl = (url: string | undefined | null) => {
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("http")) return url;
  if (url.startsWith("uploads/")) return "/" + url;
  return url;
};

/**
 * Normalize exam data from API response
 * Converts populated knowledgePoints objects to IDs for v-model binding
 */
const normalizeExamData = (examData: any) => {
  if (!examData) return examData;
  if (examData.questions && Array.isArray(examData.questions)) {
    examData.questions = examData.questions.map((q: any) => ({
      ...q,
      knowledgePoints: (q.knowledgePoints || []).map((kp: any) =>
        typeof kp === 'string' ? kp : (kp._id || kp)
      ),
    }));
  }
  return examData;
};

// -- Handlers --
const openAddQuestionsDialog = () => {
  uploadDialog.value = true;
};

const goToPreview = () => {
  if (previewData.value?._id) {
    const url = router.resolve({
      name: "ExamPreview",
      params: { id: previewData.value._id },
    }).href;
    window.open(url, "_blank");
  } else {
    ElMessage.warning("请先保存试卷再预览");
  }
};

const fetchExams = async () => {
  try {
    const res = await axios.get("/api/exams");
    exams.value = res.data;
  } catch (error) {
    console.error("Fetch exams failed", error);
  }
};

const handleKeydown = (e: KeyboardEvent) => {
  if (!slicingDialog.value) return;

  // Enter key to add slice
  if (e.key === "Enter") {
    e.preventDefault();
    addSlice();
  }

  // Delete/Backspace to remove last slice
  if (
    (e.key === "Delete" || e.key === "Backspace") &&
    slices.value.length > 0
  ) {
    // Only if not focused on an input (though there are none in the slicing dialog usually)
    if (
      document.activeElement?.tagName !== "INPUT" &&
      document.activeElement?.tagName !== "TEXTAREA"
    ) {
      e.preventDefault();
      removeSlice(slices.value.length - 1);
    }
  }
};

const calculateTotalScore = () => {
  if (!previewData.value || !previewData.value.questions) return 0;
  return previewData.value.questions.reduce(
    (sum: number, q: any) => sum + (q.maxScore || 0),
    0
  );
};

const formatDate = (date: string | Date) => {
  if (!date) return '';
  const d = new Date(date);
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
};

const beforeUpload = (file: File) => {
  const isLt10M = file.size / 1024 / 1024 < 10;
  if (!isLt10M) {
    ElMessage.error("文件大小不能超过 10MB!");
  }
  return isLt10M;
};

const handleUploadSuccess = (response: any) => {
  if (response.type === "image_scan") {
    currentSlicingImage.value = response.url;
    slices.value = [];
    uploadDialog.value = false;
    slicingDialog.value = true;
  } else {
    // Legacy support for full doc upload, merge questions
    if (previewData.value) {
      // Append mode for existing exam
      const newQuestions = (response.questions || []).map((q: any) => ({
        ...q,
        knowledgePoints: (q.knowledgePoints || []).map((kp: any) =>
          typeof kp === 'string' ? kp : (kp._id || kp)
        ),
      }));
      // Adjust numbers
      const startNum = (previewData.value.questions?.length || 0) + 1;
      newQuestions.forEach((q: any, idx: number) => {
        q.number = startNum + idx;
      });
      previewData.value.questions.push(...newQuestions);
      previewData.value.totalScore = calculateTotalScore(); // Recalc total score
      saveExam(); // Auto save
    } else {
      previewData.value = normalizeExamData(response);
    }

    uploadDialog.value = false;
    previewDialog.value = true;
    ElMessage.success("解析成功");
  }
};

const handleUploadError = (error: any) => {
  ElMessage.error("上传解析失败: " + (error.message || "未知错误"));
};

// Cropper Logic
const initCropper = () => {
  nextTick(() => {
    if (imageRef.value) {
      if (cropperInstance.value) {
        cropperInstance.value.destroy();
      }
      cropperInstance.value = new Cropper(imageRef.value, {
        viewMode: 1,
        dragMode: "crop",
        autoCrop: true,
        movable: true,
        zoomable: true,
        rotatable: true,
        scalable: true,
        responsive: true,
        restore: false,
        checkOrientation: false,
        ready() {
          if (cropperInstance.value) {
            cropperInstance.value.setCropBoxData({ height: 100 });
          }
        },
      });
    }
  });
};

const resetCropper = () => {
  if (cropperInstance.value) {
    cropperInstance.value.reset();
    cropperInstance.value.setCropBoxData({ height: 100 });
  }
};

const addSlice = () => {
  if (!cropperInstance.value) return;

  const cropData = cropperInstance.value.getData();

  cropperInstance.value
    .getCroppedCanvas({ fillColor: "#ffffff" })
    .toBlob((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        slices.value.push({
          id: Date.now(),
          blob,
          url,
        });

        // Smart Advance: Move crop box down
        const nextTop = cropData.y + cropData.height + 10; // 10px buffer
        // Check if within image bounds (approximate)
        const imageData = cropperInstance.value?.getImageData();
        if (imageData && nextTop < imageData.naturalHeight) {
          cropperInstance.value?.setData({
            ...cropData,
            y: nextTop,
          });
        }
      }
    });
};

const removeSlice = (index: number) => {
  const slice = slices.value[index];
  if (slice) {
    URL.revokeObjectURL(slice.url);
    slices.value.splice(index, 1);
  }
};

const processSlices = async () => {
  if (slices.value.length === 0) return;

  processingSlices.value = true;
  const formData = new FormData();
  slices.value.forEach((slice, index) => {
    formData.append("files", slice.blob, `slice_${index}.png`);
  });

  // Pass the exam ID to ensure slices are saved in the correct folder
  if (previewData.value && previewData.value._id) {
    formData.append("examId", previewData.value._id);
  }
  
  formData.append('tool', recognitionTool.value);

  try {
    const res = await axios.post("/api/exams/recognize-slices", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });

    // Clean up
    slices.value.forEach((s) => URL.revokeObjectURL(s.url));
    slices.value = [];
    slicingDialog.value = false;

    // Append new questions
    const newQuestions = (res.data.questions || []).map((q: any) => ({
      ...q,
      knowledgePoints: (q.knowledgePoints || []).map((kp: any) =>
        typeof kp === 'string' ? kp : (kp._id || kp)
      ),
    }));

    if (previewData.value) {
      const currentQuestions = previewData.value.questions || [];
      const startNum = currentQuestions.length + 1;

      // Update numbers for new questions
      newQuestions.forEach((q: any, idx: number) => {
        q.number = startNum + idx;
      });

      previewData.value.questions = [...currentQuestions, ...newQuestions];

      // Update total score locally
      previewData.value.totalScore = calculateTotalScore();

      // Optional: Auto-save the intermediate state
      await saveExam();
    } else {
      // Should not happen in new flow, but fallback
      previewData.value = normalizeExamData(res.data);
    }

    previewDialog.value = true;
    ElMessage.success("切片识别成功");
  } catch (error) {
    console.error(error);
    ElMessage.error("识别失败");
  } finally {
    processingSlices.value = false;
  }
};

const reRecognizeQuestion = async (row: any) => {
  if (row.recognizing || !row.imageUrl) return;
  row.recognizing = true;

  try {
    const res = await axios.post("/api/exams/re-recognize", {
      imageUrl: row.imageUrl,
    });

    if (res.data) {
      // Update row with new data
      row.content = res.data.content;
      row.type = res.data.type;
      row.maxScore = res.data.maxScore;
      ElMessage.success("重新识别成功");
    }
  } catch (error) {
    console.error("Re-recognition failed", error);
    ElMessage.error("识别失败");
  } finally {
    row.recognizing = false;
  }
};

const removeQuestion = (index: number) => {
  if (!previewData.value || !previewData.value.questions) return;
  
  previewData.value.questions.splice(index, 1);
  
  // Renumber remaining questions
  previewData.value.questions.forEach((q: any, idx: number) => {
    q.number = idx + 1;
  });
  
  previewData.value.totalScore = calculateTotalScore();
  ElMessage.success("题目已删除");
};

const processAIResults = (row: any, results: any[]) => {
  if (!results || results.length === 0) return;

  // Filter out failed results
  const validResults = results.filter((r: any) => r.success && r.answer);

  if (validResults.length === 0) {
    row.standardAnswer = "生成失败";
    return;
  }

  // Calculate consensus
  const answerCounts: Record<string, number> = {};
  validResults.forEach((r: any) => {
    // Simple normalization
    const ans = r.answer.trim(); // Could add more normalization logic
    answerCounts[ans] = (answerCounts[ans] || 0) + 1;
  });

  // Find max
  let consensusAnswer = "";
  let maxCount = 0;
  for (const [ans, count] of Object.entries(answerCounts)) {
    if (count > maxCount) {
      maxCount = count;
      consensusAnswer = ans;
    }
  }

  // Update Row
  row.standardAnswer = consensusAnswer;
  row.aiConsensus = consensusAnswer;
  row.aiAgreement = maxCount / validResults.length;
  row.aiStats = validResults.map((r: any) => ({
    provider: r.provider,
    answer: r.answer,
    reasoning: r.reasoning,
  }));
};

const regenerateSingleAnswer = async (row: any) => {
  if (row.generating) return;
  row.generating = true;

  try {
    const res = await axios.post("/api/exams/solve-question", {
      examId: previewData.value._id,
      questionNumber: row.number,
      questionContent: row.content,
      refresh: true,
    });

    processAIResults(row, res.data);
  } catch (error) {
    console.error("Single answer generation failed", error);
    ElMessage.error("生成失败");
  } finally {
    row.generating = false;
  }
};

const openAnswerEditor = (row: any) => {
  currentEditingQuestion.value = row;
  answerEditDialog.value = true;
};

const generateAnswers = async () => {
  if (
    !previewData.value ||
    !previewData.value.questions ||
    previewData.value.questions.length === 0
  ) {
    return;
  }

  // Filter questions that don't have an answer yet
  const questionsToProcess = previewData.value.questions.filter(
    (q: any) => !q.standardAnswer
  );

  if (questionsToProcess.length === 0) {
    ElMessage.info("所有题目已有答案");
    return;
  }

  generatingAnswers.value = true;
  const maxConcurrency = 3;
  let activeRequests = 0;
  let currentIndex = 0;

  // Helper to process one question
  const processNext = async () => {
    if (currentIndex >= questionsToProcess.length) return;

    const question = questionsToProcess[currentIndex++];

    // Set a loading indicator on the question itself
    question.generating = true;
    activeRequests++;

    try {
      // Check if we need to save exam first?
      // solve-question uses DB, so the Exam must exist.
      // We ensure Exam is created on "Create Exam", so ID exists.

      const res = await axios.post("/api/exams/solve-question", {
        examId: previewData.value._id,
        questionNumber: question.number,
        questionContent: question.content,
        refresh: false, // First run don't force refresh if cache exists (optional)
      });

      processAIResults(question, res.data);
    } catch (error) {
      console.error(`Failed to answer question`, error);
      question.standardAnswer = "生成失败";
    } finally {
      question.generating = false;
      activeRequests--;
      if (currentIndex < questionsToProcess.length) {
        await processNext();
      }
    }
  };

  try {
    const initialBatch = [];
    for (
      let i = 0;
      i < Math.min(maxConcurrency, questionsToProcess.length);
      i++
    ) {
      initialBatch.push(processNext());
    }
    await Promise.all(initialBatch);
    ElMessage.success("答案生成完成");
  } catch (error) {
    console.error("Concurrent generation error", error);
    ElMessage.error("生成过程发生错误");
  } finally {
    generatingAnswers.value = false;
  }
};

const exportMarkdown = () => {
  if (!previewData.value) return;

  let md = `# ${previewData.value.name || "未命名试卷"}\n\n`;
  md += `**科目:** ${previewData.value.subject || "未设置"}  **年级:** ${
    previewData.value.grade || "未设置"
  }  **总分:** ${calculateTotalScore()}\n\n---\n\n`;

  previewData.value.questions.forEach((q: any) => {
    const typeLabel =
      { choice: "选择题", fill: "填空题", essay: "解答题" }[q.type as string] ||
      q.type;
    md += `### 第 ${q.number || "?"} 题 (${q.maxScore}分) [${typeLabel}]\n\n`;
    md += `${q.content}\n\n`;

    if (q.standardAnswer) {
      md += `**答案:** ${q.standardAnswer}\n\n`;
    }

    if (q.standardLatex) {
      md += `**LaTeX:**\n$$${q.standardLatex}$$\n\n`;
    }
    md += `---\n\n`;
  });

  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${previewData.value.name || "exam"}.md`;
  link.click();
  URL.revokeObjectURL(url);
};

const saveExam = async () => {
  try {
    const dataToSave = {
      ...previewData.value,
      totalScore: calculateTotalScore(),
    };
    if (dataToSave._id) {
      // Update existing exam
      await axios.put(`/api/exams/${dataToSave._id}`, dataToSave);
    } else {
      // Create new exam
      await axios.post("/api/exams", dataToSave);
    }
    ElMessage.success("试卷保存成功");
    previewDialog.value = false;
    fetchExams();
  } catch (error) {
    ElMessage.error("保存失败");
  }
};

const viewExam = async (exam: any) => {
  try {
    // Fetch full exam data with questions and populated knowledgePoints
    const res = await axios.get(`/api/exams/${exam._id}`);
    previewData.value = normalizeExamData(res.data);
    previewDialog.value = true;
  } catch (error) {
    console.error('Failed to fetch exam details', error);
    ElMessage.error('加载试卷详情失败');
  }
};

const syncToBank = async (row: any) => {
  try {
    await ElMessageBox.confirm('确定将此题同步到原子题库吗？', '同步确认', {
      type: 'info',
      confirmButtonText: '同步'
    });

    const payload = {
      content: row.content,
      type: row.type,
      answer: row.standardAnswer || row.aiConsensus || '',
      analysis: row.aiStats?.[0]?.reasoning || '',
      knowledgePoints: row.knowledgePoints || [],
      difficulty: row.difficulty || 3,
      source: {
        year: new Date().getFullYear(),
        region: '识别同步',
        school: previewData.value?.name || '未知试卷'
      }
    };

    await axios.post('/api/bank-questions', payload);
    ElMessage.success('成功同步到原子题库');
  } catch (e) {
    if (e !== 'cancel') {
      console.error(e);
      ElMessage.error('同步失败');
    }
  }
};

const goToTemplate = (exam: any) => {
  router.push({
    name: "AnswerSheetTemplate",
    params: { id: exam._id },
  });
};

const viewAnalysis = (exam: any) => {
  router.push({
    name: "ExamAnalysisReport",
    params: { id: exam._id },
  });
};

const previewExam = (exam: any) => {
  router.push({
    name: "ExamPreview",
    params: { id: exam._id },
  });
};

const goToImageCreate = () => {
  router.push({ name: "ImageQuestionCreate" });
};

const deleteExam = async (exam: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除试卷 "${exam.name}" 吗？此操作不可恢复。`,
      '删除确认',
      {
        confirmButtonText: '确定删除',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'el-button--danger',
      }
    );
    await axios.delete(`/api/exams/${exam._id}`);
    ElMessage.success("删除成功");
    fetchExams();
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error("删除失败");
    }
  }
};

// Handle editExam query parameter to open edit dialog
const handleEditExamFromQuery = async () => {
  const editExamId = route.query.editExam as string;
  if (editExamId && exams.value.length > 0) {
    const examToEdit = exams.value.find((e: any) => e._id === editExamId);
    if (examToEdit) {
      viewExam(examToEdit);
      // Clear the query parameter to prevent reopening on refresh
      router.replace({ query: {} });
    }
  }
};

// Watch for route query changes and also check on mount
watch(
  () => route.query.editExam,
  () => {
    handleEditExamFromQuery();
  },
  { immediate: true }
);

// Also check after exams are loaded
watch(
  () => exams.value,
  () => {
    if (route.query.editExam) {
      handleEditExamFromQuery();
    }
  }
);

// -- AI图片建卷 Functions --
const stepStatus = (i: number): 'wait' | 'process' | 'finish' => {
  if (aiStep.value === 'result') return 'finish';
  if (i < aiStepIndex.value) return 'finish';
  if (i === aiStepIndex.value) return 'process';
  return 'wait';
};

const openAIDialog = () => {
  showAIDialog.value = true;
};

const onAIImageChange = (file: any) => {
  const rawFile = file.raw as File;
  if (!rawFile) return;
  aiForm.value.imageFileName = rawFile.name;

  // 读取为图片，必要时压缩（豆包限制3600万像素）
  const img = new Image();
  img.onload = () => {
    const MAX_PIXELS = 8000000;  // 800万像素（约4K分辨率），base64约10MB
    const MAX_EDGE = 3000;       // 最长边不超过3000px
    let w = img.width, h = img.height;
    const pixels = w * h;

    if (pixels > MAX_PIXELS || w > MAX_EDGE || h > MAX_EDGE) {
      const scale = Math.min(
        Math.sqrt(MAX_PIXELS / pixels),
        MAX_EDGE / Math.max(w, h),
        1,
      );
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    aiForm.value.imageBase64 = canvas.toDataURL('image/jpeg', 0.85);
  };
  img.src = URL.createObjectURL(rawFile);
};

const advanceStep = (i: number) => {
  aiStepTimer = setTimeout(() => {
    aiStepIndex.value = i;
    const remaining = STEP_DURATIONS.slice(i + 1).reduce((a, b) => a + b, 0);
    if (remaining > 0) {
      aiRemainTime.value = `约 ${Math.ceil(remaining / 60000)} 分钟`;
    } else {
      aiRemainTime.value = '即将完成';
    }
    if (i < 3) {
      advanceStep(i + 1);
    }
  }, STEP_DURATIONS[i]);
};

const clearAITimer = () => {
  if (aiStepTimer) {
    clearTimeout(aiStepTimer);
    aiStepTimer = null;
  }
};

const handleStartCreate = async () => {
  if (aiStep.value !== 'input') return;
  if (!aiForm.value.imageBase64) {
    ElMessage.warning('请上传试卷图片');
    return;
  }
  if (!aiForm.value.name.trim()) {
    ElMessage.warning('请输入试卷名称');
    return;
  }

  aiLoading.value = true;
  aiStep.value = 'progress';
  aiStepIndex.value = 0;
  aiRemainTime.value = '约 3 分钟';
  aiError.value = '';
  aiResult.value = null;

  advanceStep(0);

  try {
    const res = await axios.post(
      '/api/exams/create-from-image',
      {
        image: aiForm.value.imageBase64,
        name: aiForm.value.name,
        subject: aiForm.value.subject,
        grade: aiForm.value.grade,
      },
      { timeout: 600000 },
    );
    clearAITimer();
    aiResult.value = {
      _id: res.data._id,
      name: res.data.name,
      questionCount: res.data.questions?.length ?? 0,
      totalScore: res.data.totalScore,
    };
    aiQuestions.value = res.data.questions || [];
    aiStepIndex.value = 4;
    aiStep.value = 'result';
  } catch (err: any) {
    clearAITimer();
    aiError.value =
      err.response?.data?.message || err.message || '未知错误';
    aiStep.value = 'result';
  } finally {
    aiLoading.value = false;
  }
};

// -- 答案录入 Functions --
const fetchStudents = async () => {
  studentsLoading.value = true;
  try {
    const res = await axios.get('/api/students');
    students.value = res.data || [];
  } catch (err: any) {
    ElMessage.error('获取学生列表失败: ' + (err.response?.data?.message || err.message || '未知错误'));
  } finally {
    studentsLoading.value = false;
  }
};

const openAnswerEntry = () => {
  aiShowAnswerEntry.value = true;
  fetchStudents();
};

const selectAnswer = (option: string) => {
  if (currentAnswerQuestion.value) {
    const qNum = currentAnswerQuestion.value.number;
    studentAnswersMap.value[qNum] = option;
  }
  showAnswerInputDialog.value = false;
  currentAnswerQuestion.value = null;
};

const openAnswerDialog = (question: any) => {
  currentAnswerQuestion.value = question;
  showAnswerInputDialog.value = true;
};

const submitAnswers = async () => {
  if (!aiSelectedStudentId.value) {
    ElMessage.warning('请先选择学生');
    return;
  }
  if (!aiResult.value) return;
  if (submitAnswersLoading.value) return;

  submitAnswersLoading.value = true;
  const answers = aiQuestions.value.map((q: any) => ({
    questionId: q._id,
    content: studentAnswersMap.value[q.number] || '未作答',
  }));

  try {
    await axios.post('/api/student-answers', {
      examId: aiResult.value._id,
      studentId: aiSelectedStudentId.value,
      studentName: aiSelectedStudentName.value,
      answers,
    });
    ElMessage.success('答案提交成功，即将跳转判题页面');
    showAIDialog.value = false;
    router.push({
      name: 'Grading',
      query: {
        examId: aiResult.value._id,
        studentId: aiSelectedStudentId.value,
      },
    });
  } catch (err: any) {
    ElMessage.error('提交失败: ' + (err.response?.data?.message || err.message || '未知错误'));
  } finally {
    submitAnswersLoading.value = false;
  }
};

const goBackToResult = () => {
  aiShowAnswerEntry.value = false;
};

const handleRetryCreate = () => {
  aiStep.value = 'input';
  aiError.value = '';
  aiResult.value = null;
  aiStepIndex.value = 0;
};

const goToAITemplate = () => {
  if (!aiResult.value) return;
  router.push({
    name: 'AnswerSheetTemplate',
    params: { id: aiResult.value._id },
  });
  showAIDialog.value = false;
};

const goToAIPreview = () => {
  if (!aiResult.value) return;
  const url = router.resolve({
    name: 'ExamPreview',
    params: { id: aiResult.value._id },
  }).href;
  window.open(url, '_blank');
};

const onAIDialogClosed = () => {
  clearAITimer();
  aiStep.value = 'input';
  aiStepIndex.value = 0;
  aiRemainTime.value = '约 3 分钟';
  aiError.value = '';
  aiResult.value = null;
  aiForm.value = {
    imageBase64: '',
    imageFileName: '',
    name: '',
    subject: '数学',
    grade: '高三',
  };
  // 答案录入状态清理
  aiShowAnswerEntry.value = false;
  aiQuestions.value = [];
  aiSelectedStudentId.value = '';
  aiSelectedStudentName.value = '';
  studentAnswersMap.value = {};
  students.value = [];
  currentAnswerQuestion.value = null;
  showAnswerInputDialog.value = false;
  submitAnswersLoading.value = false;
  aiUploadRef.value?.clearFiles();
};

// Lifecycle Hooks
onMounted(() => {
  fetchExams();
  fetchKnowledgePoints();
  window.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeydown);
  clearAITimer();
});
</script>

<style scoped>
:deep(.el-image-viewer__img) {
  background-color: #ffffff;
}
:deep(.el-image-viewer__canvas) {
  background-color: rgba(
    0,
    0,
    0,
    0.5
  ); /* Ensure mask is visible but image area has its own logic if needed */
}
</style>
