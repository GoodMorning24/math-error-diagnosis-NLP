<template>
  <el-dialog
    :model-value="visible"
    :title="`题目拓展信息 - 第 ${question?.number} 题`"
    width="900px"
    :close-on-click-modal="false"
    @update:model-value="emit('update:visible', $event)"
  >
    <div v-if="question" class="extension-info-dialog">
      <!-- Question Preview -->
      <div class="mb-4 p-3 bg-gray-50 rounded border">
        <div class="text-xs text-gray-500 mb-1">题目内容</div>
        <div class="text-sm text-gray-800">
          <MathRenderer :formula="question.content" />
        </div>
      </div>

      <!-- Loading State -->
      <div v-if="loading" class="py-8 text-center">
        <el-skeleton :rows="5" animated />
        <div class="mt-3 text-gray-400 animate-pulse text-xs">AI 正在分析拓展信息...</div>
      </div>

      <!-- Extension Info Content -->
      <div v-else-if="extension" class="space-y-4">
        <el-tabs v-model="activeTab" type="border-card">
          <!-- Basic Info Tab -->
          <el-tab-pane label="基本信息" name="basic">
            <div class="grid grid-cols-2 gap-4">
              <!-- Question Type -->
              <div class="col-span-2">
                <label class="text-xs font-semibold text-gray-600">题目类型</label>
                <div class="flex gap-2 mt-1">
                  <el-input
                    v-model="extension.questionType.mainType"
                    placeholder="主类型"
                    size="small"
                  />
                  <el-input
                    v-model="extension.questionType.subType"
                    placeholder="子类型"
                    size="small"
                  />
                </div>
              </div>

              <!-- Characteristics -->
              <div class="col-span-2">
                <label class="text-xs font-semibold text-gray-600">题目特征</label>
                <div class="grid grid-cols-2 gap-2 mt-1">
                  <div>
                    <div class="text-[10px] text-gray-400 mb-1">条件</div>
                    <el-input
                      v-model="extension.characteristics.conditions"
                      placeholder="条件（逗号分隔）"
                      type="textarea"
                      :rows="2"
                      size="small"
                      @change="updateCharacteristics('conditions', $event)"
                    />
                  </div>
                  <div>
                    <div class="text-[10px] text-gray-400 mb-1">问题</div>
                    <el-input
                      v-model="extension.characteristics.questions"
                      placeholder="问题（逗号分隔）"
                      type="textarea"
                      :rows="2"
                      size="small"
                      @change="updateCharacteristics('questions', $event)"
                    />
                  </div>
                </div>
              </div>

              <!-- Solution Template -->
              <div class="col-span-2">
                <label class="text-xs font-semibold text-gray-600">解题模板</label>
                <div class="grid grid-cols-2 gap-2 mt-1">
                  <el-input
                    v-model="extension.solutionTemplate.mainline"
                    placeholder="主线思路"
                    size="small"
                  />
                  <el-input
                    v-model="extension.solutionTemplate.coreTechnique"
                    placeholder="核心技巧"
                    size="small"
                  />
                </div>
              </div>

              <!-- Knowledge Points -->
              <div class="col-span-2">
                <label class="text-xs font-semibold text-gray-600">知识点</label>
                <div class="grid grid-cols-2 gap-2 mt-1">
                  <div>
                    <div class="text-[10px] text-gray-400 mb-1">核心知识点</div>
                    <el-input
                      v-model="extension.knowledgePoints.core"
                      placeholder="核心知识点（逗号分隔）"
                      type="textarea"
                      :rows="2"
                      size="small"
                      @change="updateKnowledgePoints('core', $event)"
                    />
                  </div>
                  <div>
                    <div class="text-[10px] text-gray-400 mb-1">组合方式</div>
                    <el-input
                      v-model="extension.knowledgePoints.combination"
                      placeholder="组合方式"
                      type="textarea"
                      :rows="2"
                      size="small"
                    />
                  </div>
                </div>
              </div>
            </div>
          </el-tab-pane>

          <!-- Analysis Tab -->
          <el-tab-pane label="分析维度" name="analysis">
            <div class="space-y-3">
              <!-- Core Techniques -->
              <div>
                <label class="text-xs font-semibold text-gray-600">核心技巧</label>
                <el-input
                  v-model="extension.coreTechniques"
                  placeholder="核心技巧（逗号分隔）"
                  type="textarea"
                  :rows="2"
                  size="small"
                  class="mt-1"
                  @change="updateArrayField('coreTechniques', $event)"
                />
              </div>

              <!-- Common Pitfalls -->
              <div>
                <label class="text-xs font-semibold text-gray-600">常见陷阱</label>
                <el-input
                  v-model="extension.commonPitfalls"
                  placeholder="常见陷阱（逗号分隔）"
                  type="textarea"
                  :rows="2"
                  size="small"
                  class="mt-1"
                  @change="updateArrayField('commonPitfalls', $event)"
                />
              </div>

              <!-- Abilities -->
              <div>
                <label class="text-xs font-semibold text-gray-600">能力要求</label>
                <el-input
                  v-model="extension.abilities"
                  placeholder="能力要求（逗号分隔）"
                  type="textarea"
                  :rows="2"
                  size="small"
                  class="mt-1"
                  @change="updateArrayField('abilities', $event)"
                />
              </div>

              <!-- Thinking Methods -->
              <div>
                <label class="text-xs font-semibold text-gray-600">思维方法</label>
                <el-input
                  v-model="extension.thinkingMethods"
                  placeholder="思维方法（逗号分隔）"
                  type="textarea"
                  :rows="2"
                  size="small"
                  class="mt-1"
                  @change="updateArrayField('thinkingMethods', $event)"
                />
              </div>

              <!-- Error Reasons -->
              <div>
                <label class="text-xs font-semibold text-gray-600">错误原因</label>
                <el-input
                  v-model="extension.errorReasons"
                  placeholder="错误原因（逗号分隔）"
                  type="textarea"
                  :rows="2"
                  size="small"
                  class="mt-1"
                  @change="updateArrayField('errorReasons', $event)"
                />
              </div>
            </div>
          </el-tab-pane>

          <!-- AI Analysis Tab -->
          <el-tab-pane label="AI 分析" name="ai">
            <div class="space-y-3">
              <el-button
                v-if="!extension.aiAnalysis"
                type="primary"
                size="small"
                @click="handleAIAnalyze"
                :loading="loading"
              >
                <el-icon class="mr-1"><MagicStick /></el-icon>
                生成 AI 分析
              </el-button>
              <el-button
                v-else
                type="primary"
                size="small"
                @click="handleAIAnalyze"
                :loading="loading"
              >
                <el-icon class="mr-1"><Refresh /></el-icon>
                重新生成
              </el-button>

              <div v-if="extension.aiAnalysis" class="space-y-3">
                <div class="bg-blue-50 p-3 rounded border border-blue-200">
                  <h4 class="text-xs font-bold text-blue-700 mb-1">题眼</h4>
                  <p class="text-sm text-blue-800">{{ extension.aiAnalysis.questionEye }}</p>
                </div>

                <div class="bg-green-50 p-3 rounded border border-green-200">
                  <h4 class="text-xs font-bold text-green-700 mb-1">条件转化</h4>
                  <p class="text-sm text-green-800">{{ extension.aiAnalysis.conditionTransform }}</p>
                </div>

                <div class="bg-purple-50 p-3 rounded border border-purple-200">
                  <h4 class="text-xs font-bold text-purple-700 mb-1">相似障碍</h4>
                  <div class="flex flex-wrap gap-1 mt-1">
                    <el-tag
                      v-for="(obstacle, idx) in extension.aiAnalysis.similarObstacles"
                      :key="idx"
                      size="small"
                      type="info"
                    >
                      {{ obstacle }}
                    </el-tag>
                  </div>
                </div>

                <div class="text-xs text-gray-400">
                  分析于 {{ formatDate(extension.aiAnalysis.analyzedAt) }} • 模型: {{ extension.aiAnalysis.provider }}
                </div>
              </div>
            </div>
          </el-tab-pane>
        </el-tabs>
      </div>

      <!-- Empty State -->
      <div v-else class="py-12 text-center text-gray-400">
        <el-icon class="text-5xl mb-3"><InfoFilled /></el-icon>
        <p>暂无拓展信息</p>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-between items-center">
        <div class="text-sm text-gray-500">
          {{ extension ? '拓展信息已加载' : '点击"生成分析"创建拓展信息' }}
        </div>
        <div class="space-x-2">
          <el-button @click="emit('update:visible', false)">关闭</el-button>
          <el-button
            v-if="!extension"
            type="primary"
            @click="handleAnalyze"
            :loading="loading"
          >
            生成分析
          </el-button>
          <el-button
            v-else
            type="success"
            @click="handleSave"
          >
            保存修改
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { MagicStick, Refresh, InfoFilled } from '@element-plus/icons-vue';
import MathRenderer from '@/components/MathRenderer.vue';
import type { Question } from '@/shared/types';
import type { QuestionExtensionInfo } from '@/types/extension';

interface Props {
  visible: boolean;
  question: Question | null;
  loading?: boolean;
  extension?: QuestionExtensionInfo | null;
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  extension: null,
});

const emit = defineEmits<{
  'update:visible': [value: boolean];
  'analyze': [];
  'ai-analyze': [];
  'save': [extension: QuestionExtensionInfo];
}>();

const activeTab = ref<'basic' | 'analysis' | 'ai'>('basic');

/**
 * Handle analyze button click
 */
function handleAnalyze(): void {
  emit('analyze');
}

/**
 * Handle AI analyze button click
 */
function handleAIAnalyze(): void {
  emit('ai-analyze');
}

/**
 * Handle save button click
 */
function handleSave(): void {
  if (props.extension) {
    emit('save', props.extension);
  }
}

/**
 * Format date for display
 */
function formatDate(date: Date): string {
  return new Date(date).toLocaleString('zh-CN');
}

/**
 * Update array field from comma-separated string
 */
function updateArrayField(field: keyof QuestionExtensionInfo, value: string): void {
  if (!props.extension) return;
  (props.extension[field] as string[]) = value
    .split(',')
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

/**
 * Update characteristics
 */
function updateCharacteristics(subField: 'conditions' | 'questions', value: string): void {
  if (!props.extension) return;
  props.extension.characteristics[subField] = value
    .split(',')
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

/**
 * Update knowledge points
 */
function updateKnowledgePoints(subField: 'core' | 'combination', value: string): void {
  if (!props.extension) return;
  if (subField === 'core') {
    props.extension.knowledgePoints.core = value
      .split(',')
      .map(s => s.trim())
      .filter(s => s.length > 0);
  } else {
    props.extension.knowledgePoints.combination = value;
  }
}
</script>

<style scoped>
.extension-info-dialog {
  /* Container styles */
}

:deep(.el-textarea__inner) {
  font-family: inherit;
}
</style>
