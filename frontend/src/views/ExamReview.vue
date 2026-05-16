<template>
  <div class="p-6 h-screen flex flex-col">
    <!-- Header -->
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-4">
        <el-button @click="goBack" circle>
          <el-icon><ArrowLeft /></el-icon>
        </el-button>
        <h1 class="text-2xl font-bold">{{ pageTitle }}</h1>
      </div>
      <div class="flex items-center gap-3">
        <!-- Tab 切换 -->
        <el-radio-group v-model="activeTab" size="small">
          <el-radio-button value="slice">切题识别</el-radio-button>
          <el-radio-button
            value="analysis"
            :disabled="slices.length === 0 || !hasConfirmedSlices"
          >
            试卷分析
          </el-radio-button>
        </el-radio-group>
        <!-- 表单信息 -->
        <el-input
          v-model="reviewData.name"
          placeholder="试卷名称"
          style="width: 200px"
        />
        <el-select
          v-model="reviewData.subject"
          placeholder="科目"
          style="width: 100px"
        >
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
        <el-select
          v-model="reviewData.grade"
          placeholder="年级"
          style="width: 100px"
        >
          <el-option label="高一" value="高一" />
          <el-option label="高二" value="高二" />
          <el-option label="高三" value="高三" />
        </el-select>
        <el-date-picker
          v-model="reviewData.examDate"
          type="date"
          placeholder="考试日期"
          format="YYYY-MM-DD"
          value-format="YYYY-MM-DD"
          style="width: 130px"
          clearable
        />
      </div>
    </div>

    <!-- Main Content - Slice Mode -->
    <div v-if="activeTab === 'slice'" class="flex-1 flex gap-4 min-h-0">
      <!-- Left: Upload & Slice -->
      <div class="w-3/5 flex flex-col gap-4">
        <!-- Step 1: Upload -->
        <div class="bg-white rounded-lg shadow p-4">
          <h2 class="text-lg font-semibold mb-3">1. 上传试卷图片</h2>
          <el-upload
            class="upload-demo w-full"
            drag
            action="#"
            :auto-upload="false"
            :on-change="handleFileChange"
            :file-list="[]"
            multiple
            accept="image/*"
          >
            <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
            <div class="el-upload__text">
              拖拽图片到此处，或<em>点击上传</em><br />
              <span class="text-sm text-gray-400">支持多张图片</span>
            </div>
          </el-upload>

          <!-- 上传状态显示 -->
          <div
            v-if="uploadingImage"
            class="mt-2 text-blue-500 flex items-center gap-2"
          >
            <el-icon class="animate-spin"><Loading /></el-icon>
            <span>正在上传中...</span>
          </div>

          <!-- Image Preview -->
          <div v-if="images.length > 0" class="mt-4 p-4 bg-gray-50 rounded-lg">
            <div class="flex items-center justify-between mb-2">
              <h3 class="font-semibold">已上传 ({{ images.length }} 张)</h3>
              <el-button size="small" type="danger" @click="clearImages"
                >清空</el-button
              >
            </div>
            <div class="grid grid-cols-5 gap-2">
              <div
                v-for="(img, index) in images"
                :key="img.id"
                class="relative group cursor-pointer"
                :class="{ 'ring-2 ring-blue-500': currentImageIndex === index }"
                draggable="true"
                @click="currentImageIndex = index"
                @dragstart="handleImageDragStart(index)"
                @dragover="handleImageDragOver($event, index)"
                @dragend="handleImageDragEnd"
              >
                <img
                  :src="img.url"
                  class="w-full h-20 object-cover rounded border"
                />
                <div
                  class="absolute top-1 left-1 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded"
                >
                  {{ index + 1 }}
                </div>
                <!-- 预览按钮 -->
                <el-button
                  size="small"
                  type="primary"
                  circle
                  class="absolute bottom-1 left-1 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  @click.stop="previewImage(index)"
                >
                  <el-icon><View /></el-icon>
                </el-button>
                <!-- 删除按钮 -->
                <el-button
                  size="small"
                  type="danger"
                  circle
                  class="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  @click.stop="removeImage(index)"
                >
                  <el-icon><Close /></el-icon>
                </el-button>
              </div>
            </div>
          </div>
        </div>

        <!-- Step 2: Slice -->
        <div
          class="bg-white rounded-lg shadow p-4 flex-1 flex flex-col min-h-0"
        >
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-lg font-semibold">2. 切题</h2>
            <el-select v-model="sliceMode" style="width: 130px" size="small">
              <el-option label="单页切题" value="single" />
              <el-option
                label="双页切题"
                value="double"
                :disabled="images.length < 2"
              />
              <el-option
                label="三页切题"
                value="triple"
                :disabled="images.length < 3"
              />
            </el-select>
          </div>
          <el-button
            type="primary"
            :disabled="!currentImage"
            @click="openSlicingDialog"
          >
            <el-icon class="mr-1"><Crop /></el-icon>
            开始切题
          </el-button>

          <!-- Slices Preview -->
          <div v-if="slices.length > 0" class="mt-4 flex-1 overflow-y-auto">
            <div class="flex items-center justify-between mb-2">
              <span class="text-sm font-medium"
                >已切片 ({{ slices.length }})</span
              >
              <el-button size="small" type="danger" plain @click="clearSlices">
                清除切片
              </el-button>
            </div>
            <div class="grid grid-cols-4 gap-2">
              <div
                v-for="(slice, index) in slices"
                :key="slice.id"
                class="relative group"
              >
                <el-image
                  :src="slice.imageUrl"
                  fit="cover"
                  class="w-full h-20 rounded border cursor-pointer hover:shadow-md transition-shadow"
                  :preview-src-list="slices.map((s) => s.imageUrl)"
                  :initial-index="index"
                />
                <div
                  class="absolute top-1 left-1 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded"
                >
                  {{ index + 1 }}
                </div>
                <el-button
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
      </div>

      <!-- Right: Slice Panel -->
      <div class="w-2/5">
        <SlicePanel
          :review-id="reviewId"
          :slices="slices"
          @update:slices="updateSlices"
        />
      </div>
    </div>

    <!-- Main Content - Analysis Mode -->
    <div v-else-if="activeTab === 'analysis'" class="flex-1 min-h-0">
      <AnalysisPanel
        :review-id="reviewId"
        :review-name="reviewData.name || '未命名试卷'"
        :review-subject="reviewData.subject || '数学'"
        :slice-count="confirmedSliceCount"
      />
    </div>

    <!-- Slicing Dialog with SmartBoard -->
    <el-dialog
      v-model="slicingDialogVisible"
      :title="getSlicingDialogTitle()"
      fullscreen
      destroy-on-close
    >
      <div class="h-full flex flex-col">
        <!-- Multi-page Mode Indicator -->
        <div
          v-if="sliceMode !== 'single'"
          class="bg-blue-50 border-b border-blue-200 px-4 py-3"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-4">
              <span class="font-medium text-blue-800">
                {{ sliceMode === "double" ? "双页切题模式" : "三页切题模式" }}
              </span>
              <el-steps :active="multiPageStep" finish-status="success" simple>
                <el-step
                  v-for="i in sliceMode === 'double' ? 2 : 3"
                  :key="i"
                  :title="`第 ${i} 页`"
                />
              </el-steps>
            </div>
            <div class="text-sm text-blue-600">
              当前: 第 {{ multiPageStep + 1 }} 页
            </div>
          </div>
        </div>

        <!-- Multi-page start selector (shown in double/triple mode when step is 0) -->
        <div
          v-if="sliceMode !== 'single' && multiPageStep === 0"
          class="bg-gray-50 p-4 border-b"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <el-icon class="text-blue-600"><InfoFilled /></el-icon>
              <span class="text-sm text-blue-800"
                >选择相邻{{
                  sliceMode === "double" ? "两" : "三"
                }}页进行跨页切题：</span
              >
            </div>
            <div class="flex items-center gap-2">
              <el-select
                v-model="multiPageStartIndex"
                placeholder="选择起始页"
                size="small"
                style="width: 150px"
                :disabled="multiPageStep > 0"
              >
                <el-option
                  v-for="(_img, index) in getAvailableStartPages()"
                  :key="index"
                  :label="
                    sliceMode === 'double'
                      ? `第 ${index + 1}-${index + 2} 页`
                      : `第 ${index + 1}-${index + 2}-${index + 3} 页`
                  "
                  :value="index"
                />
              </el-select>
              <el-button
                v-if="multiPageStep === 0"
                type="primary"
                size="small"
                @click="startMultiPageSelection"
                :disabled="multiPageStartIndex === null"
              >
                开始框选
              </el-button>
              <el-button
                v-else
                type="danger"
                size="small"
                @click="cancelMultiPageSelection"
              >
                取消跨页
              </el-button>
            </div>
          </div>
          <!-- 框选进度提示 -->
          <div v-if="multiPageStep > 0" class="mt-2 flex items-center gap-2">
            <el-steps :active="multiPageStep" finish-status="success" simple>
              <el-step
                v-for="i in sliceMode === 'double' ? 2 : 3"
                :key="i"
                :title="`第 ${i} 页`"
              />
            </el-steps>
            <span class="text-sm text-gray-600 ml-2">
              (当前在第 {{ (multiPageStartIndex ?? 0) + multiPageStep + 1 }} 页)
            </span>
          </div>
        </div>

        <!-- Main Content Area -->
        <div class="flex-1 flex min-h-0">
          <!-- SmartBoard Container -->
          <div class="flex-1 relative overflow-hidden bg-gray-200">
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

              <el-button
                type="primary"
                size="small"
                round
                @click="autoDetectLayout"
                :loading="cutting"
              >
                AI 自动布局
              </el-button>
            </div>

            <SmartBoard
              v-if="currentImage"
              ref="boardRef"
              :image-src="currentImage"
              :regions="tempRegions"
              :active-id="activeRegionId"
              :mode="boardMode"
              :config="{
                showLabels: true,
                allowDrag: true,
                allowResize: true,
              }"
              :extension-mode="smartBoardExtensionMode"
              @add="handleRegionAdd"
              @remove="handleRegionRemove"
              @change="handleRegionChange"
              @select="handleRegionSelect"
              @extension:start="handleSmartBoardExtensionStart"
              @extension:confirm="handleSmartBoardExtensionConfirm"
            />
          </div>

          <!-- Sidebar -->
          <div class="w-80 bg-white border-l flex flex-col">
            <div class="p-4 border-b">
              <el-button
                type="success"
                class="w-full"
                :disabled="
                  tempRegions.length === 0 && pendingMergedSlices.length === 0
                "
                @click="confirmSlices"
              >
                确认切片 ({{ tempRegions.length + pendingMergedSlices.length }})
              </el-button>
            </div>

            <!-- Extension mode preview panel -->
            <div
              v-if="
                smartBoardExtensionMode.isActive &&
                smartBoardExtensionMode.step === 2
              "
              class="p-3 bg-green-50 border-b border-green-200"
            >
              <div class="flex items-center justify-between mb-2">
                <span class="text-sm font-semibold text-green-800">
                  <el-icon class="mr-1"><View /></el-icon>
                  跨区合并模式
                </span>
                <el-button
                  size="small"
                  type="danger"
                  link
                  @click="handleSmartBoardExtensionCancel"
                >
                  <el-icon><Close /></el-icon>
                </el-button>
              </div>
              <p class="text-xs text-green-600 mb-2">
                调整扩展区域后，点击区域右侧绿色确认按钮完成合并
              </p>
              <div class="flex gap-2">
                <el-button
                  size="small"
                  type="success"
                  class="flex-1"
                  @click="handleSmartBoardExtensionConfirm"
                >
                  <el-icon class="mr-1"><Check /></el-icon>
                  确认合并
                </el-button>
                <el-button
                  size="small"
                  @click="handleSmartBoardExtensionCancel"
                >
                  取消
                </el-button>
              </div>
            </div>

            <!-- Pending merged slices preview -->
            <div
              v-if="pendingMergedSlices.length > 0"
              class="p-3 bg-purple-50 border-b border-purple-200"
            >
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
                  <el-image :src="slice.url" fit="cover" class="w-full h-20" />
                  <div
                    class="absolute top-1 left-1 bg-purple-500/80 text-white text-[10px] px-1 py-0.5 rounded"
                  >
                    {{ idx + 1 }}
                  </div>
                  <el-button
                    size="small"
                    type="danger"
                    circle
                    class="absolute top-1 right-1 opacity-0 hover:opacity-100 transition-opacity z-10"
                    @click.stop="removePendingMergedSlice(idx)"
                  >
                    <el-icon><Close /></el-icon>
                  </el-button>
                </div>
              </div>
              <p class="text-xs text-purple-600 mt-2">
                可拖拽排序 • 点击"确认切片"后添加到列表
              </p>
            </div>

            <!-- Region list -->
            <div class="flex-1 overflow-y-auto p-4">
              <div class="flex items-center justify-between mb-3">
                <span class="text-sm font-medium text-gray-700"
                  >已框选区域</span
                >
                <el-tag size="small" type="info"
                  >{{ tempRegions.length }} 个</el-tag
                >
              </div>
              <div
                v-if="tempRegions.length === 0"
                class="text-center text-gray-400 py-8"
              >
                <p>暂无框选区域</p>
                <p class="text-sm mt-1">在图片上拖拽鼠标框选</p>
              </div>
              <div v-else class="space-y-3">
                <div
                  v-for="(region, index) in tempRegions"
                  :key="region.id"
                  class="border p-2 rounded relative group hover:border-primary transition-colors cursor-pointer"
                  :class="[
                    {
                      'border-primary bg-primary/5':
                        activeRegionId === region.id,
                    },
                    { 'opacity-50 scale-95': draggingSliceIndex === index },
                  ]"
                  :draggable="true"
                  @click="activeRegionId = region.id"
                  @dragstart="handleSliceDragStart(index)"
                  @dragover="handleSliceDragOver($event, index)"
                  @dragend="handleSliceDragEnd"
                >
                  <div class="flex justify-between items-center mb-1">
                    <div class="flex items-center gap-2">
                      <el-icon class="text-gray-400 cursor-move"
                        ><Rank
                      /></el-icon>
                      <span class="text-xs font-bold text-gray-500"
                        >题目 {{ index + 1 }}</span
                      >
                      <el-tag
                        v-if="region.meta?.isExtension"
                        size="small"
                        type="warning"
                        >扩展</el-tag
                      >
                      <el-tag
                        v-if="region.meta?.isExtendedBy"
                        size="small"
                        type="info"
                        >原区</el-tag
                      >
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
                    区域: {{ (region.w * 100).toFixed(0) }}% x
                    {{ (region.h * 100).toFixed(0) }}%
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer Actions -->
        <div class="p-4 border-t bg-white flex justify-between items-center">
          <div class="text-sm text-gray-500">
            <span v-if="tempRegions.length > 0">
              已框选 {{ tempRegions.length }} 个区域
            </span>
            <span v-else> 提示：在图片上拖拽鼠标框选题目区域 </span>
          </div>
          <div class="flex gap-2">
            <el-button @click="closeSlicingDialog">取消</el-button>
            <el-button
              v-if="sliceMode !== 'single' && multiPageStep > 0"
              @click="previousPage"
            >
              上一步
            </el-button>
            <el-button
              v-if="
                sliceMode !== 'single' && multiPageStep < getTotalSteps() - 1
              "
              type="primary"
              :disabled="tempRegions.length === 0"
              @click="nextPage"
            >
              下一步
            </el-button>
            <el-button
              v-if="
                sliceMode !== 'single' && multiPageStep === getTotalSteps() - 1
              "
              type="success"
              :disabled="tempRegions.length === 0 || generatingSlices"
              :loading="generatingSlices"
              @click="confirmMultiPageSlices"
            >
              {{ generatingSlices ? "生成中..." : "确认切片" }}
            </el-button>
            <el-button
              v-if="sliceMode === 'single'"
              type="primary"
              :disabled="tempRegions.length === 0"
              @click="confirmSlices"
            >
              确认切片 ({{ tempRegions.length }})
            </el-button>
          </div>
        </div>
      </div>
    </el-dialog>

    <!-- 图片预览对话框 -->
    <el-dialog
      v-model="previewDialogVisible"
      title="图片预览"
      width="80%"
      center
      destroy-on-close
    >
      <div class="flex items-center justify-center bg-gray-100 rounded-lg p-4">
        <el-image
          v-if="previewImageUrl"
          :src="previewImageUrl"
          fit="contain"
          class="max-w-full max-h-[70vh]"
          :preview-src-list="[previewImageUrl]"
        />
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import {
  ArrowLeft,
  UploadFilled,
  Crop,
  View,
  Close,
  InfoFilled,
  Loading,
  FullScreen,
  ZoomIn,
  ZoomOut,
  Check,
  Rank,
} from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import type { UploadFile } from 'element-plus';
import type { SubjectEnum, GradeEnum } from '@/types/exam-review';
import type { IRegion } from '@/shared/types/image-schema';
import SmartBoard from '@/components/smart-board/SmartBoard.vue';
import { ImageKit } from '@/utils/image-kit';
import { examReviewApi } from '@/api/exam-review';
import type { ExamReviewSlice } from '@/types/exam-review';
import axios from 'axios';
import SlicePanel from '@/components/exam-review/SlicePanel.vue';
import AnalysisPanel from '@/components/exam-review/AnalysisPanel.vue';

const router = useRouter();
const route = useRoute();

// 判断模式：新建还是编辑
const isNewMode = computed(() => route.name === 'ExamReviewCreate');
const pageTitle = computed(() => isNewMode.value ? '新建试卷点评' : '试卷点评详情');

// State
const reviewId = ref('');
const reviewData = ref({
  name: '',
  subject: '' as SubjectEnum | '',
  grade: '' as GradeEnum | '',
  examDate: null as string | null,
});

const images = ref<Array<{
  id: string;
  url: string;
  file?: File | null;
  ossUrl?: string;
  width?: number;
  height?: number;
}>>([]);
const slices = ref<ExamReviewSlice[]>([]);
const currentImageIndex = ref(0);

// Tab state
const activeTab = ref<'slice' | 'analysis'>('slice');

// Computed for analysis panel
const hasConfirmedSlices = computed(() => {
  return slices.value.some(s => s.status === 'confirmed');
});

const confirmedSliceCount = computed(() => {
  return slices.value.filter(s => s.status === 'confirmed').length;
});

// Multi-page slicing state
const sliceMode = ref<'single' | 'double' | 'triple'>('single');
const multiPageStartIndex = ref<number | null>(null);
const multiPageStep = ref(0); // 0=未开始, 1,2,3=各页进度
const multiPageRegions = ref<Array<{ pageIndex: number; regions: IRegion[] }>>([]);
const generatingSlices = ref(false);

// 当前跨页区域（用于宽度锁定）
const currentMultiPageRegion = ref<{
  pages: Array<{
    pageIndex: number;
    x: number;
    y: number;
    w: number;
    h: number;
  }>;
} | null>(null);

// Dialog state
const slicingDialogVisible = ref(false);

// SmartBoard state
const tempRegions = ref<IRegion[]>([]);
const activeRegionId = ref<string | null>(null);
const boardRef = ref<InstanceType<typeof SmartBoard> | null>(null);
const boardMode = ref<'draw' | 'edit'>('draw');
const cutting = ref(false);

// Extension mode state for cross-column questions (单页跨区合并)
const smartBoardExtensionMode = ref({
  isActive: false,
  originalRegionId: null as string | null,
  extensionRegionId: null as string | null,
  step: 0 as 0 | 1 | 2,
});

// Pending merged slices (待确认的合并切片)
const pendingMergedSlices = ref<Array<{ id: number; blob: Blob; url: string }>>([]);

// Slice drag state
const draggingSliceIndex = ref<number | null>(null);
const currentDraggingPendingSliceIndex = ref<number | null>(null);

// Helper to check if a pending slice is being dragged
const isPendingSliceBeingDragged = (index: number) => {
  return currentDraggingPendingSliceIndex.value === index;
};

// Handle pending slice drag start
const handlePendingSliceDragStart = (index: number) => {
  currentDraggingPendingSliceIndex.value = index;
};

// Handle pending slice drag over
const handlePendingSliceDragOver = (e: DragEvent, index: number) => {
  e.preventDefault();
  if (currentDraggingPendingSliceIndex.value === null || currentDraggingPendingSliceIndex.value === index) return;

  const draggedItem = pendingMergedSlices.value[currentDraggingPendingSliceIndex.value];
  pendingMergedSlices.value.splice(currentDraggingPendingSliceIndex.value, 1);
  pendingMergedSlices.value.splice(index, 0, draggedItem);

  currentDraggingPendingSliceIndex.value = index;
};

// Handle pending slice drag end
const handlePendingSliceDragEnd = () => {
  currentDraggingPendingSliceIndex.value = null;
};

// Remove pending merged slice
const removePendingMergedSlice = (index: number) => {
  const slice = pendingMergedSlices.value[index];
  if (slice) {
    URL.revokeObjectURL(slice.url);
    pendingMergedSlices.value.splice(index, 1);
    ElMessage.info('已删除待确认切片');
  }
};

const currentImage = computed(() => {
  if (images.value.length === 0) return '';
  const index = currentImageIndex.value ?? 0;
  return images.value[index]?.url || '';
});

// Navigation
const goBack = () => {
  router.push({ name: 'ExamReviewList' });
};

// 加载已有数据
const loading = ref(false);

const loadExamReview = async (id: string) => {
  loading.value = true;
  try {
    const data = await examReviewApi.findOne(id);
    reviewId.value = data._id;

    // 恢复表单数据
    reviewData.value = {
      name: data.name || '',
      subject: data.subject || '',
      grade: data.grade || '',
      examDate: data.examDate ? String(new Date(data.examDate).toISOString().split('T')[0]) : null,
    };

    // 恢复图片列表
    if (data.images && data.images.length > 0) {
      images.value = data.images.map((img: any) => ({
        id: img.id || img._id,
        url: img.url,
        ossUrl: img.url,
        width: img.width,
        height: img.height,
        file: null as any, // 已上传的图片没有 file
      }));
    }

    // 恢复切片列表
    if (data.slices && data.slices.length > 0) {
      slices.value = data.slices.map((slice: any, index: number) => ({
        id: slice.id || slice._id,
        imageUrl: slice.imageUrl,
        sourceImageIds: slice.sourceImageIds || [],
        bbox: slice.bbox,
        isCrossPage: slice.isCrossPage || false,
        crossPageInfo: slice.crossPageInfo,
        status: slice.status || 'pending',
        markdown: slice.markdown || '',
        editedMarkdown: slice.editedMarkdown || '',
        recognizedAt: slice.recognizedAt,
        order: slice.order ?? index,
      }));
    }

    ElMessage.success('数据加载成功');
  } catch (error) {
    console.error('Load exam review error:', error);
    ElMessage.error('加载数据失败');
    // 加载失败返回列表
    router.push({ name: 'ExamReviewList' });
  } finally {
    loading.value = false;
  }
};

// 页面加载时检查是否为编辑模式
onMounted(async () => {
  const id = route.params.id;
  if (id && id !== 'create') {
    await loadExamReview(id as string);
  }
});

// Image Upload with persistence
const uploadingImage = ref(false);

const handleFileChange = async (file: UploadFile) => {
  const rawFile = file.raw;
  if (!rawFile) return false;

  // Show uploading state
  uploadingImage.value = true;

  try {
    // Create review record if not exists
    if (!reviewId.value) {
      const createResponse = await examReviewApi.create({
        name: reviewData.value.name || '未命名试卷',
        subject: reviewData.value.subject || '数学',
        grade: reviewData.value.grade || '高三',
        examDate: reviewData.value.examDate || new Date().toISOString().split('T')[0],
      });
      reviewId.value = createResponse._id;
      ElMessage.success('试卷点评记录已创建');
    }

    // Upload file to OSS via backend
    const uploadResult = await examReviewApi.uploadFile(rawFile, reviewId.value);

    // Create local preview URL for display
    const localUrl = URL.createObjectURL(rawFile);

    // Add image to local state
    images.value.push({
      id: uploadResult.imageId || Date.now() + Math.random().toString(36).substring(2),
      url: localUrl, // Use local URL for display (faster)
      file: rawFile,
      ossUrl: uploadResult.url, // Store OSS URL for persistence
      width: uploadResult.width,
      height: uploadResult.height,
    });

    // Auto-switch to newly uploaded image
    currentImageIndex.value = images.value.length - 1;

    ElMessage.success('图片上传成功');
  } catch (error) {
    console.error('Upload error:', error);
    ElMessage.error('图片上传失败');
  } finally {
    uploadingImage.value = false;
  }

  return false;
};

const clearImages = () => {
  images.value = [];
  slices.value = [];
  currentImageIndex.value = 0;
};

const removeImage = async (index: number) => {
  const image = images.value[index];
  if (!image) return;

  // 如果有后端记录 ID 和图片 ID，则调用 API 删除
  if (reviewId.value && image.id) {
    try {
      await examReviewApi.removeImage(reviewId.value, image.id);
      ElMessage.success('图片已从服务器删除');
    } catch (error) {
      console.error('Remove image from server error:', error);
      ElMessage.warning('服务器删除失败，仅从本地移除');
    }
  }

  // 从本地状态中删除
  images.value.splice(index, 1);

  // Adjust current index if needed
  if (currentImageIndex.value >= images.value.length) {
    currentImageIndex.value = Math.max(0, images.value.length - 1);
  }

  // 清空切片
  slices.value = [];
};

// 预览图片
const previewDialogVisible = ref(false);
const previewImageUrl = ref('');

const previewImage = (index: number) => {
  const image = images.value[index];
  if (!image) return;
  previewImageUrl.value = image.ossUrl || image.url;
  previewDialogVisible.value = true;
};
// Image Drag & Drop for reordering
const draggingImageIndex = ref<number | null>(null);

const handleImageDragStart = (index: number) => {
  draggingImageIndex.value = index;
};

const handleImageDragOver = (e: DragEvent, index: number) => {
  e.preventDefault();
  if (draggingImageIndex.value === null || draggingImageIndex.value === index) return;
  const draggedItem = images.value[draggingImageIndex.value];
  if (!draggedItem) return;
  images.value.splice(draggingImageIndex.value, 1);
  images.value.splice(index, 0, draggedItem);
  draggingImageIndex.value = index;
};

const handleImageDragEnd = () => {
  draggingImageIndex.value = null;
};

// Slice Management
const clearSlices = () => {
  slices.value = [];
};

const removeSlice = (index: number) => {
  slices.value.splice(index, 1);
};

// Slicing Dialog with SmartBoard
const openSlicingDialog = () => {
  if (!currentImage.value) {
    ElMessage.warning('请先上传图片');
    return;
  }

  // Reset temporary regions
  tempRegions.value = [];
  activeRegionId.value = null;

  // Initialize multi-page mode
  if (sliceMode.value === 'double' || sliceMode.value === 'triple') {
    multiPageStep.value = 0;
    multiPageRegions.value = [];
    // 默认从第一张图片开始
    const availablePages = getAvailableStartPages();
    if (availablePages.length > 0) {
      multiPageStartIndex.value = 0;
      // 切换到起始页图片
      currentImageIndex.value = 0;
    }
  }

  slicingDialogVisible.value = true;
};

const closeSlicingDialog = () => {
  slicingDialogVisible.value = false;
  // Reset multi-page state
  multiPageStep.value = 0;
  multiPageRegions.value = [];
  multiPageStartIndex.value = null;
  currentMultiPageRegion.value = null;
  tempRegions.value = [];
  activeRegionId.value = null;
};

const getSlicingDialogTitle = () => {
  if (sliceMode.value === 'single') return '切题';
  if (sliceMode.value === 'double') return '双页切题';
  return '三页切题';
};

const getAvailableStartPages = () => {
  const pageCount = sliceMode.value === 'double' ? 2 : 3;
  const maxStart = images.value.length - pageCount;
  if (maxStart < 0) return [];
  return Array.from({ length: maxStart + 1 }, (_, i) => i);
};

// 开始跨页选择
const startMultiPageSelection = () => {
  if (multiPageStartIndex.value === null) {
    ElMessage.warning('请先选择起始页');
    return;
  }

  multiPageStep.value = 0;  // 从第 0 步开始
  tempRegions.value = [];
  multiPageRegions.value = [];  // 清空之前保存的区域

  // 切换到起始页
  currentImageIndex.value = multiPageStartIndex.value;

  ElMessage.info(`请在第 ${multiPageStartIndex.value + 1} 页框选题目区域`);
};

// 取消跨页选择
const cancelMultiPageSelection = () => {
  multiPageStep.value = 0;
  multiPageRegions.value = [];
  tempRegions.value = [];
};

const getTotalSteps = () => {
  return sliceMode.value === 'double' ? 2 : 3;
};

const nextPage = () => {
  if (sliceMode.value === 'single') return;

  // Save current page regions
  if (tempRegions.value.length === 0) {
    ElMessage.warning('请先框选至少一个区域');
    return;
  }

  // 在递增 step 之前计算当前页索引
  const currentPageIndex = multiPageStartIndex.value === null
    ? currentImageIndex.value
    : multiPageStartIndex.value + multiPageStep.value;

  // 保存当前页的框选信息
  multiPageRegions.value.push({
    pageIndex: currentPageIndex,
    regions: [...tempRegions.value],
  });

  // 初始化跨页区域信息（保存第一页的宽度用于锁定）
  if (!currentMultiPageRegion.value) {
    const firstRegion = tempRegions.value[0];
    if (firstRegion) {
      currentMultiPageRegion.value = {
        pages: [{
          pageIndex: currentPageIndex,
          x: firstRegion.x,
          y: firstRegion.y,
          w: firstRegion.w,
          h: firstRegion.h,
        }]
      };
    }
  } else {
    // 添加后续页的区域信息
    const currentRegion = tempRegions.value[0];
    if (currentRegion) {
      currentMultiPageRegion.value.pages.push({
        pageIndex: currentPageIndex,
        x: currentRegion.x,
        y: currentRegion.y,
        w: currentRegion.w,
        h: currentRegion.h,
      });
    }
  }

  // Clear current regions
  tempRegions.value = [];

  // Move to next step and page
  multiPageStep.value++;
  const nextImageIndex = (multiPageStartIndex.value ?? 0) + multiPageStep.value;
  currentImageIndex.value = nextImageIndex;

  // 如果是最后一步之前，创建宽度锁定的预览区域
  const totalSteps = sliceMode.value === 'double' ? 2 : 3;
  if (multiPageStep.value < totalSteps && currentMultiPageRegion.value?.pages[0]) {
    const firstPage = currentMultiPageRegion.value.pages[0];
    // 创建宽度锁定的预览区域
    tempRegions.value = [{
      id: `width_lock_preview_${Date.now()}`,
      type: 'question_stem',
      x: firstPage.x,
      y: 0.05,  // 从顶部开始
      w: firstPage.w,  // 锁定宽度
      h: Math.min(0.5, Math.max(0.2, firstPage.h * 0.7)),  // 基于第一页高度估算
      label: `第 ${multiPageStep.value + 1} 页 (宽度锁定)`,
    }];
    activeRegionId.value = tempRegions.value[0]?.id || null;
    ElMessage.info(`请在第 ${nextImageIndex + 1} 页调整题目区域（宽度已锁定）`);
  }
};

const previousPage = () => {
  if (sliceMode.value === 'single' || multiPageStep.value === 0) return;

  // Remove last saved regions
  multiPageRegions.value.pop();

  // Move back
  multiPageStep.value--;
  const prevPageIndex = multiPageStartIndex.value === null
    ? currentImageIndex.value - 1
    : multiPageStartIndex.value + multiPageStep.value;
  currentImageIndex.value = prevPageIndex;

  // Restore regions for this page
  const saved = multiPageRegions.value.find(r => r.pageIndex === prevPageIndex);
  if (saved) {
    tempRegions.value = [...saved.regions];
  }
};

// SmartBoard region handlers
const handleRegionAdd = (region: IRegion) => {
  tempRegions.value.push(region);
  // Auto-select the newly added region to enable extension mode
  activeRegionId.value = region.id;

  ElMessage.success(`已添加区域 ${tempRegions.value.length}`);
};

const handleRegionRemove = (id: string) => {
  const index = tempRegions.value.findIndex(r => r.id === id);
  if (index !== -1) {
    tempRegions.value.splice(index, 1);
    ElMessage.info('已删除区域');
  }
};

const handleRegionChange = (region: IRegion) => {
  const index = tempRegions.value.findIndex(r => r.id === region.id);
  if (index !== -1) {
    tempRegions.value[index] = region;
  }
};

const handleRegionSelect = (id: string | null) => {
  activeRegionId.value = id;
};

// --- AI Auto Layout ---
const autoDetectLayout = async () => {
  if (!currentImage.value) return;
  cutting.value = true;
  try {
    const formData = new FormData();
    const blob = await fetch(currentImage.value).then(r => r.blob());
    const file = new File([blob], 'image.jpg', { type: 'image/jpeg' });
    formData.append('file', file);
    formData.append('subject', reviewData.value.subject || '数学');
    formData.append('grade', reviewData.value.grade || '高三');
    formData.append('imageType', 'scan');
    formData.append('cutType', 'question');

    const res = await axios.post('/api/aliyun-ocr/cut-questions-file', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });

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
    }).filter(Boolean) as IRegion[];

    tempRegions.value.push(...detected);
    ElMessage.success(`识别到 ${detected.length} 道题目`);
  } catch (error) {
    console.error('Auto layout error:', error);
    ElMessage.error('自动布局失败');
  } finally {
    cutting.value = false;
  }
};

// --- Slice Drag Handlers ---
const handleSliceDragStart = (index: number) => {
  draggingSliceIndex.value = index;
};

const handleSliceDragOver = (e: DragEvent, index: number) => {
  e.preventDefault();
  if (draggingSliceIndex.value === null || draggingSliceIndex.value === index) return;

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

// --- Extension Mode Handlers (单页跨区合并) ---
const handleSmartBoardExtensionStart = (regionId: string) => {
  const region = tempRegions.value.find(r => r.id === regionId);
  if (!region) return;

  // Create extension region to the right
  const extensionX = Math.min(region.x + region.w + 0.02, 0.95);
  const extensionRegion: IRegion = {
    id: 'ext_' + Date.now(),
    type: 'question_stem',
    x: extensionX,
    y: region.y,
    w: Math.min(region.w, 0.95 - extensionX),
    h: region.h,
    label: '扩展区域',
    meta: {
      isExtension: true,
      extensionOf: region.id,
    },
  };

  tempRegions.value.push(extensionRegion);

  // Mark original region
  region.meta = region.meta || {};
  region.meta.isExtendedBy = extensionRegion.id;

  smartBoardExtensionMode.value = {
    isActive: true,
    originalRegionId: regionId,
    extensionRegionId: extensionRegion.id,
    step: 2,
  };

  activeRegionId.value = extensionRegion.id;
  ElMessage.info('已创建扩展区域，调整后点击绿色确认按钮完成合并');
};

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

    // Add to pending merged slices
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

  resetSmartBoardExtensionMode();
};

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

const resetSmartBoardExtensionMode = () => {
  smartBoardExtensionMode.value = {
    isActive: false,
    originalRegionId: null,
    extensionRegionId: null,
    step: 0,
  };
};

// Watch for region selection changes to enable extension mode
watch(activeRegionId, (newId) => {
  // When no region is selected, reset extension mode (but keep step 2 active)
  if (!newId) {
    if (smartBoardExtensionMode.value.step !== 2) {
      smartBoardExtensionMode.value.isActive = false;
    }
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
  const canExtend = !region.meta?.isExtension && !region.meta?.isExtendedBy;

  if (canExtend) {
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

// Update slices from SlicePanel
const updateSlices = (newSlices: ExamReviewSlice[]) => {
  slices.value = newSlices;
};

// Confirm slices and generate images
const confirmSlices = async () => {
  if (tempRegions.value.length === 0 && pendingMergedSlices.value.length === 0) {
    ElMessage.warning('请先框选至少一个区域');
    return;
  }

  if (!reviewId.value) {
    ElMessage.error('请先创建试卷');
    return;
  }

  try {
    const currentImg = images.value[currentImageIndex.value];
    if (!currentImg) {
      ElMessage.error('无法获取当前图片');
      return;
    }

    const newSlices: ExamReviewSlice[] = [];
    generatingSlices.value = true;
    ElMessage.info('正在生成切片...');

    // Process regular regions
    if (tempRegions.value.length > 0) {
      // Determine the image source - use backend proxy for OSS URLs to avoid CORS issues
      let imageSource: string | Blob = currentImg.url;

      // If the URL is an OSS URL (http/https) and we have a reviewId, fetch through backend proxy
      if ((currentImg.url.startsWith('http://') || currentImg.url.startsWith('https://')) && reviewId.value) {
        try {
          const blob = await examReviewApi.getImageBlob(reviewId.value, currentImg.id);
          imageSource = blob;
        } catch (error) {
          console.error('Failed to fetch image blob:', error);
          ElMessage.error('图片加载失败，请重试');
          return;
        }
      }

      // Generate slices using ImageKit
      const sliceResults = await ImageKit.sliceImage(
        imageSource,
        tempRegions.value,
        { quality: 0.9, format: 'image/jpeg' }
      );

      // Upload each slice to OSS and get URL
      ElMessage.info(`正在上传 ${sliceResults.length} 个切片...`);
      for (const result of sliceResults) {
        try {
          // Upload slice blob to OSS
          const uploadResult = await examReviewApi.uploadSliceImage(
            reviewId.value,
            result.blob,
            result.regionId
          );

          newSlices.push({
            id: result.regionId,
            imageUrl: uploadResult.url, // Use OSS URL instead of data URL
            sourceImageIds: [currentImg.id],
            bbox: result.rect ? { x: result.rect.x, y: result.rect.y } : undefined,
            isCrossPage: false,
            status: 'pending',
            order: slices.value.length + newSlices.length,
          });
        } catch (error) {
          console.error(`Failed to upload slice ${result.regionId}:`, error);
          ElMessage.error(`切片 ${result.regionId} 上传失败`);
        }
      }
    }

    // Add pending merged slices - upload to OSS
    if (pendingMergedSlices.value.length > 0) {
      ElMessage.info(`正在上传 ${pendingMergedSlices.value.length} 个合并切片...`);
      for (const slice of pendingMergedSlices.value) {
        try {
          // Upload merged slice blob to OSS
          const uploadResult = await examReviewApi.uploadSliceImage(
            reviewId.value,
            slice.blob,
            `merged_${slice.id}`
          );

          newSlices.push({
            id: `merged_${slice.id}`,
            imageUrl: uploadResult.url, // Use OSS URL
            sourceImageIds: [currentImg.id],
            isCrossPage: false,
            isMerged: true,
            status: 'pending',
            order: slices.value.length + newSlices.length,
          });
        } catch (error) {
          console.error(`Failed to upload merged slice ${slice.id}:`, error);
          ElMessage.error(`合并切片上传失败`);
        }
      }

      // Clear pending merged slices after adding
      pendingMergedSlices.value = [];
    }

    // Add to slices array
    slices.value.push(...newSlices);

    // 持久化切片到后端 (只存储 OSS URL，不再存储 base64)
    if (reviewId.value && newSlices.length > 0) {
      try {
        await examReviewApi.saveSlices(reviewId.value, {
          slices: newSlices.map(slice => ({
            id: slice.id,
            imageUrl: slice.imageUrl,
            sourceImageIds: slice.sourceImageIds,
            bbox: slice.bbox,
            isCrossPage: slice.isCrossPage,
            isMerged: slice.isMerged,
            status: slice.status,
            order: slice.order,
          }))
        });
        ElMessage.success(`成功生成并保存 ${newSlices.length} 个切片`);
      } catch (error) {
        console.error('Save slices error:', error);
        ElMessage.warning('切片已生成但保存失败，请手动保存');
      }
    } else if (newSlices.length === 0) {
      ElMessage.warning('没有成功生成任何切片');
    }

    // Reset temp regions
    tempRegions.value = [];
    slicingDialogVisible.value = false;
  } catch (error) {
    console.error('Error generating slices:', error);
    ElMessage.error('生成切片失败');
  } finally {
    generatingSlices.value = false;
  }
};

// Confirm multi-page slices
const confirmMultiPageSlices = async () => {
  // Save last page regions
  if (tempRegions.value.length === 0) {
    ElMessage.warning('请先框选至少一个区域');
    return;
  }

  const currentPageIndex = multiPageStartIndex.value === null
    ? currentImageIndex.value
    : multiPageStartIndex.value + multiPageStep.value;

  multiPageRegions.value.push({
    pageIndex: currentPageIndex,
    regions: [...tempRegions.value],
  });

  try {
    generatingSlices.value = true;
    if (multiPageStartIndex.value === null) {
      ElMessage.error('未找到起始页');
      return;
    }

    let sliceCount = 0;
    const newSlices: ExamReviewSlice[] = [];

    if (sliceMode.value === 'double') {
      // Double-page mode: merge regions from two pages
      const page1 = multiPageRegions.value[0];
      const page2 = multiPageRegions.value[1];

      if (!page1 || !page2) {
        ElMessage.error('页面数据不完整');
        return;
      }

      // Assume one region per page for double-page slicing
      if (page1.regions.length !== 1 || page2.regions.length !== 1) {
        ElMessage.warning('双页模式每页应只框选一个区域');
      }

      const img1 = images.value[page1.pageIndex];
      const img2 = images.value[page2.pageIndex];

      if (!img1 || !img2) {
        ElMessage.error('无法获取图片');
        return;
      }

      // Fetch image blobs through backend proxy to avoid CORS
      ElMessage.info('正在加载图片...');
      const [blob1, blob2] = await Promise.all([
        examReviewApi.getImageBlob(reviewId.value!, img1.id),
        examReviewApi.getImageBlob(reviewId.value!, img2.id),
      ]);

      // Create blob URLs for ImageKit
      let blobUrl1: string | null = null;
      let blobUrl2: string | null = null;

      try {
        blobUrl1 = URL.createObjectURL(blob1);
        blobUrl2 = URL.createObjectURL(blob2);

        // Generate merged slices
        for (const region1 of page1.regions) {
          for (const region2 of page2.regions) {
            const blob = await ImageKit.extractDoublePageRegion(
              blobUrl1,
              blobUrl2,
              { x: region1.x, y: region1.y, w: region1.w, h: region1.h },
              { x: region2.x, y: region2.y, w: region2.w, h: region2.h },
              20 // 20px gap
            );

            // Upload to OSS instead of using data URL
            ElMessage.info(`正在上传双页切片 ${sliceCount + 1}...`);
            const uploadResult = await examReviewApi.uploadSliceImage(
              reviewId.value!,
              blob,
              `${region1.id}-${region2.id}`
            );

            newSlices.push({
              id: `${region1.id}-${region2.id}`,
              imageUrl: uploadResult.url, // Use OSS URL
              sourceImageIds: [img1.id, img2.id],
              isCrossPage: true,
              crossPageInfo: {
                pageIndices: [page1.pageIndex, page2.pageIndex],
                regions: [
                  { x: region1.x, y: region1.y },
                  { x: region2.x, y: region2.y },
                ]
              },
              status: 'pending',
              order: slices.value.length + sliceCount,
            });
            sliceCount++;
          }
        }
      } finally {
        // Clean up blob URLs
        if (blobUrl1) URL.revokeObjectURL(blobUrl1);
        if (blobUrl2) URL.revokeObjectURL(blobUrl2);
      }

      // 持久化跨页切片到后端 (只存储 OSS URL)
      if (sliceCount > 0) {
        try {
          await examReviewApi.saveSlices(reviewId.value!, {
            slices: newSlices.map(slice => ({
              id: slice.id,
              imageUrl: slice.imageUrl,
              sourceImageIds: slice.sourceImageIds,
              isCrossPage: slice.isCrossPage,
              crossPageInfo: slice.crossPageInfo,
              status: slice.status,
              order: slice.order,
            }))
          });
          slices.value.push(...newSlices);
          ElMessage.success(`成功生成并保存 ${sliceCount} 个双页切片`);
        } catch (error) {
          console.error('Save cross-page slices error:', error);
          ElMessage.warning('切片已生成但保存失败');
        }
      }
    } else if (sliceMode.value === 'triple') {
      // Triple-page mode: chain merge (page1 + page2, then result + page3)
      const page1 = multiPageRegions.value[0];
      const page2 = multiPageRegions.value[1];
      const page3 = multiPageRegions.value[2];

      if (!page1 || !page2 || !page3) {
        ElMessage.error('页面数据不完整');
        return;
      }

      const img1 = images.value[page1.pageIndex];
      const img2 = images.value[page2.pageIndex];
      const img3 = images.value[page3.pageIndex];

      if (!img1 || !img2 || !img3) {
        ElMessage.error('无法获取图片');
        return;
      }

      // Fetch image blobs through backend proxy to avoid CORS
      ElMessage.info('正在加载图片...');
      const [blob1, blob2, blob3] = await Promise.all([
        examReviewApi.getImageBlob(reviewId.value!, img1.id),
        examReviewApi.getImageBlob(reviewId.value!, img2.id),
        examReviewApi.getImageBlob(reviewId.value!, img3.id),
      ]);

      // Create blob URLs for ImageKit
      let blobUrl1: string | null = null;
      let blobUrl2: string | null = null;
      let blobUrl3: string | null = null;

      try {
        blobUrl1 = URL.createObjectURL(blob1);
        blobUrl2 = URL.createObjectURL(blob2);
        blobUrl3 = URL.createObjectURL(blob3);

        // Generate merged slices by chaining
        for (const region1 of page1.regions) {
          for (const region2 of page2.regions) {
            for (const region3 of page3.regions) {
              // First merge page1 and page2
              const tempBlob = await ImageKit.extractDoublePageRegion(
                blobUrl1,
                blobUrl2,
                { x: region1.x, y: region1.y, w: region1.w, h: region1.h },
                { x: region2.x, y: region2.y, w: region2.w, h: region2.h },
                20 // 20px gap
              );

              // Load the merged blob as an image
              const tempImgUrl = await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = (e) => resolve(e.target?.result as string);
                reader.readAsDataURL(tempBlob);
              });

              // Create a temporary region for the merged image (full image)
              const mergedRegion = { x: 0, y: 0, w: 1, h: 1 };

              // Now merge with page3
              const finalBlob = await ImageKit.extractDoublePageRegion(
                tempImgUrl,
                blobUrl3,
                mergedRegion,
                { x: region3.x, y: region3.y, w: region3.w, h: region3.h },
                20 // 20px gap
              );

              // Upload to OSS instead of using data URL
              ElMessage.info(`正在上传三页切片 ${sliceCount + 1}...`);
              const uploadResult = await examReviewApi.uploadSliceImage(
                reviewId.value!,
                finalBlob,
                `${region1.id}-${region2.id}-${region3.id}`
              );

              newSlices.push({
                id: `${region1.id}-${region2.id}-${region3.id}`,
                imageUrl: uploadResult.url, // Use OSS URL
                sourceImageIds: [img1.id, img2.id, img3.id],
                isCrossPage: true,
                crossPageInfo: {
                  pageIndices: [page1.pageIndex, page2.pageIndex, page3.pageIndex],
                  regions: [
                    { x: region1.x, y: region1.y },
                    { x: region2.x, y: region2.y },
                    { x: region3.x, y: region3.y },
                  ]
                },
                status: 'pending',
                order: slices.value.length + sliceCount,
              });
              sliceCount++;
            }
          }
        }
      } finally {
        // Clean up blob URLs
        if (blobUrl1) URL.revokeObjectURL(blobUrl1);
        if (blobUrl2) URL.revokeObjectURL(blobUrl2);
        if (blobUrl3) URL.revokeObjectURL(blobUrl3);
      }
      // 持久化三页切片到后端 (只存储 OSS URL)
      if (sliceCount > 0) {
        try {
          await examReviewApi.saveSlices(reviewId.value!, {
            slices: newSlices.map(slice => ({
              id: slice.id,
              imageUrl: slice.imageUrl,
              sourceImageIds: slice.sourceImageIds,
              isCrossPage: slice.isCrossPage,
              crossPageInfo: slice.crossPageInfo,
              status: slice.status,
              order: slice.order,
            }))
          });
          slices.value.push(...newSlices);
          ElMessage.success(`成功生成并保存 ${sliceCount} 个三页切片`);
        } catch (error) {
          console.error('Save triple-page slices error:', error);
          ElMessage.warning('切片已生成但保存失败');
        }
      }
    }

    slicingDialogVisible.value = false;

    // Reset multi-page state
    multiPageStep.value = 0;
    multiPageRegions.value = [];
    multiPageStartIndex.value = null;
    tempRegions.value = [];
  } catch (error) {
    console.error('Error generating multi-page slices:', error);
    ElMessage.error('生成跨页切片失败');
  } finally {
    generatingSlices.value = false;
  }
};
</script>

<style scoped>
.upload-demo :deep(.el-upload) {
  width: 100%;
}

.upload-demo :deep(.el-upload-dragger) {
  width: 100%;
  min-height: 150px;
}
</style>
