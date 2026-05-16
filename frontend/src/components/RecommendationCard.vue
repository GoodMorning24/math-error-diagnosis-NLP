<template>
  <el-card 
    class="recommendation-card"
    :class="{
      'selected': isSelected,
      'variant': isVariant,
      'expanded': isExpanded
    }"
    @click="toggleExpanded"
  >
    <template #header>
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-3">
          <div class="flex items-center space-x-2">
            <span class="text-lg font-semibold text-gray-900">{{ index + 1 }}.</span>
            <el-tag :type="getDifficultyTagType(problem.difficulty)" size="small">
              {{ getDifficultyText(problem.difficulty) }}
            </el-tag>
            <el-tag :type="getTypeTagType(problem.type)" size="small">
              {{ getTypeText(problem.type) }}
            </el-tag>
          </div>
        </div>
        
        <div class="flex items-center space-x-3">
          <div class="flex items-center space-x-1">
            <el-icon class="text-blue-500"><TrendCharts /></el-icon>
            <span class="text-sm font-medium text-blue-600">
              {{ (problem.confidence * 100).toFixed(1) }}%
            </span>
          </div>
          
          <el-button-group size="small">
            <el-button @click.stop="selectProblem" :type="isSelected ? 'primary' : ''">
              <el-icon><Check /></el-icon>
            </el-button>
            <el-button @click.stop="toggleExpanded">
              <el-icon>
                <component :is="isExpanded ? 'ArrowUp' : 'ArrowDown'" />
              </el-icon>
            </el-button>
          </el-button-group>
        </div>
      </div>
    </template>

    <!-- Problem Content -->
    <div class="problem-content">
      <div 
        class="text-gray-800"
        :class="{ 'line-clamp-3': !isExpanded }"
      >
        {{ problem.content }}
      </div>
      
      <!-- Show more/less button for long content -->
      <div v-if="isLongContent && !isExpanded" class="mt-2">
        <el-button type="text" size="small" @click.stop="toggleExpanded">
          <el-icon class="mr-1"><ArrowDown /></el-icon>
          展开完整内容
        </el-button>
      </div>
    </div>

    <!-- Expanded Content -->
    <div v-if="isExpanded" class="expanded-content mt-4 pt-4 border-t border-gray-200">
      <!-- Reasoning -->
      <div class="mb-4">
        <h4 class="text-sm font-medium text-gray-700 mb-2">推荐理由</h4>
        <div class="bg-blue-50 p-3 rounded-lg text-sm text-blue-800">
          {{ problem.reasoning }}
        </div>
      </div>

      <!-- Metadata -->
      <div v-if="problem.metadata" class="mb-4">
        <h4 class="text-sm font-medium text-gray-700 mb-2">题目信息</h4>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div v-if="problem.metadata.knowledgePoints?.length">
            <span class="text-xs text-gray-500">知识点：</span>
            <div class="flex flex-wrap gap-1 mt-1">
              <el-tag
                v-for="point in problem.metadata.knowledgePoints"
                :key="point"
                size="small"
                type="info"
              >
                {{ point }}
              </el-tag>
            </div>
          </div>
          
          <div v-if="problem.metadata.estimatedDuration">
            <span class="text-xs text-gray-500">预计用时：</span>
            <span class="text-sm font-medium">{{ problem.metadata.estimatedDuration }}分钟</span>
          </div>
          
          <div v-if="problem.metadata.source">
            <span class="text-xs text-gray-500">题目来源：</span>
            <span class="text-sm font-medium">{{ problem.metadata.source }}</span>
          </div>
        </div>
      </div>

      <!-- Key Features Comparison -->
      <div class="mb-4">
        <h4 class="text-sm font-medium text-gray-700 mb-2">关键特征</h4>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div class="comparison-item">
            <div class="text-xs text-gray-500">难度匹配</div>
            <FeatureMatch :score="getFeatureScore('difficulty')" />
          </div>
          <div class="comparison-item">
            <div class="text-xs text-gray-500">题型相似</div>
            <FeatureMatch :score="getFeatureScore('type')" />
          </div>
          <div class="comparison-item">
            <div class="text-xs text-gray-500">知识关联</div>
            <FeatureMatch :score="getFeatureScore('knowledge')" />
          </div>
          <div class="comparison-item">
            <div class="text-xs text-gray-500">方法相关</div>
            <FeatureMatch :score="getFeatureScore('method')" />
          </div>
        </div>
      </div>

      <!-- User Feedback Section -->
      <div class="mb-4">
        <h4 class="text-sm font-medium text-gray-700 mb-3">题目评价</h4>
        <div class="flex items-center space-x-4">
          <div class="flex items-center space-x-2">
            <span class="text-sm text-gray-600">是否有用：</span>
            <el-button-group size="small">
              <el-button 
                :type="feedback.useful === true ? 'success' : ''"
                @click="submitUsefulFeedback(true)"
              >
                <el-icon><Like /></el-icon>
                有用
              </el-button>
              <el-button 
                :type="feedback.useful === false ? 'warning' : ''"
                @click="submitUsefulFeedback(false)"
              >
                <el-icon><Dislike /></el-icon>
                无用
              </el-button>
            </el-button-group>
          </div>
          
          <el-button size="small" @click="showFeedbackDialog = true">
            <el-icon><ChatDotRound /></el-icon>
            添加评论
          </el-button>
        </div>
      </div>

      <!-- Action Buttons -->
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-2">
          <el-button size="small" @click="copyProblem">
            <el-icon><CopyDocument /></el-icon>
            复制题目
          </el-button>
          <el-button size="small" @click="editProblem">
            <el-icon><Edit /></el-icon>
            编辑题目
          </el-button>
        </div>
        
        <div class="flex items-center space-x-2">
          <el-button size="small" type="primary" @click="addToCollection">
            <el-icon><Collection /></el-icon>
            收藏
          </el-button>
          <el-button size="small" type="success" @click="generateSimilar">
            <el-icon><Magic /></el-icon>
            生成更多
          </el-button>
        </div>
      </div>
    </div>

    <!-- Feedback Dialog -->
    <el-dialog
      v-model="showFeedbackDialog"
      title="提交反馈"
      width="400px"
      @close="resetFeedback"
    >
      <el-form :model="feedbackForm" label-width="100px">
        <el-form-item label="评分">
          <el-rate v-model="feedbackForm.rating" :max="5" />
        </el-form-item>
        
        <el-form-item label="反馈类型">
          <el-select v-model="feedbackForm.type" placeholder="选择反馈类型">
            <el-option label="题目质量" value="quality" />
            <el-option label="难度匹配" value="difficulty" />
            <el-option label="相似性" value="similarity" />
            <el-option label="其他建议" value="other" />
          </el-select>
        </el-form-item>
        
        <el-form-item label="具体意见">
          <el-input
            v-model="feedbackForm.comment"
            type="textarea"
            :rows="4"
            placeholder="请输入您的意见和建议..."
          />
        </el-form-item>
      </el-form>
      
      <template #footer>
        <el-button @click="showFeedbackDialog = false">取消</el-button>
        <el-button type="primary" @click="submitDetailedFeedback">提交反馈</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue';
import { ElMessage } from 'element-plus';
import {
  TrendCharts, Check, ArrowDown, ArrowUp, Like, Dislike, ChatDotRound,
  CopyDocument, Edit, Collection, Magic
} from '@element-plus/icons-vue';

import FeatureMatch from './FeatureMatch.vue';
import type * as MathTypes from '../types/math-recommendation';

type RecommendedProblem = MathTypes.RecommendedProblem;

interface Props {
  problem: RecommendedProblem;
  index: number;
  isVariant?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  isVariant: false
});

const emit = defineEmits<{
  select: [problem: RecommendedProblem];
  feedback: [problemId: string, feedback: any];
}>();

// State
const isExpanded = ref(false);
const isSelected = ref(false);
const showFeedbackDialog = ref(false);

const feedback = reactive({
  useful: null as boolean | null,
  rating: 0,
  comments: [] as string[]
});

const feedbackForm = reactive({
  rating: 5,
  type: '',
  comment: ''
});

// Computed Properties
const isLongContent = computed(() => {
  return props.problem.content.length > 200;
});

// Methods
const toggleExpanded = () => {
  isExpanded.value = !isExpanded.value;
};

const selectProblem = () => {
  isSelected.value = !isSelected.value;
  emit('select', props.problem);
};

const submitUsefulFeedback = (useful: boolean) => {
  feedback.useful = useful;
  
  const feedbackData = {
    useful,
    timestamp: new Date().toISOString()
  };
  
  emit('feedback', props.problem.id, feedbackData);
  ElMessage.success(useful ? '感谢您的反馈！' : '我们会继续改进推荐质量');
};

const submitDetailedFeedback = () => {
  const feedbackData = {
    rating: feedbackForm.rating,
    type: feedbackForm.type,
    comment: feedbackForm.comment,
    timestamp: new Date().toISOString()
  };
  
  emit('feedback', props.problem.id, feedbackData);
  
  showFeedbackDialog.value = false;
  ElMessage.success('反馈已提交，感谢您的建议！');
  resetFeedback();
};

const resetFeedback = () => {
  feedbackForm.rating = 5;
  feedbackForm.type = '';
  feedbackForm.comment = '';
};

const copyProblem = () => {
  navigator.clipboard.writeText(props.problem.content).then(() => {
    ElMessage.success('题目已复制到剪贴板');
  }).catch(() => {
    ElMessage.error('复制失败');
  });
};

const editProblem = () => {
  ElMessage.info('编辑功能开发中...');
};

const addToCollection = () => {
  ElMessage.success('已添加到收藏夹');
};

const generateSimilar = () => {
  ElMessage.info('生成更多相似题目...');
};

const getFeatureScore = (feature: string): number => {
  // Mock feature comparison scores based on confidence
  const baseScore = props.problem.confidence;
  const featureScores = {
    'difficulty': baseScore * 0.9,
    'type': baseScore * 0.85,
    'knowledge': baseScore * 0.95,
    'method': baseScore * 0.8
  };
  
  return featureScores[feature] || baseScore;
};

// Utility Methods
const getDifficultyTagType = (difficulty: string) => {
  switch (difficulty) {
    case 'basic': return 'success';
    case 'advanced': return 'warning';
    case 'challenging': return 'danger';
    default: return '';
  }
};

const getDifficultyText = (difficulty: string) => {
  switch (difficulty) {
    case 'basic': return '基础';
    case 'advanced': return '进阶';
    case 'challenging': return '挑战';
    default: return difficulty;
  }
};

const getTypeTagType = (type: string) => {
  switch (type) {
    case 'single-choice': return 'primary';
    case 'multiple-choice': return 'success';
    case 'fill-blank': return 'info';
    case 'open-ended': return 'warning';
    case 'proof': return 'danger';
    default: return '';
  }
};

const getTypeText = (type: string) => {
  switch (type) {
    case 'single-choice': return '单选题';
    case 'multiple-choice': return '多选题';
    case 'fill-blank': return '填空题';
    case 'open-ended': return '解答题';
    case 'proof': return '证明题';
    default: return type;
  }
};
</script>

<style scoped>
.recommendation-card {
  transition: all 0.3s ease;
  cursor: pointer;
  border-radius: 8px;
}

.recommendation-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  transform: translateY(-2px);
}

.recommendation-card.selected {
  border-color: #409eff;
  box-shadow: 0 0 0 2px rgba(64, 158, 255, 0.2);
}

.recommendation-card.variant {
  border-left: 4px solid #e6a23c;
}

.recommendation-card.expanded {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.problem-content {
  line-height: 1.6;
}

.line-clamp-3 {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.expanded-content {
  animation: slideDown 0.3s ease-out;
}

@keyframes slideDown {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.comparison-item {
  text-align: center;
  padding: 8px;
  background: #f8fafc;
  border-radius: 6px;
}

.el-button-group .el-button {
  border-radius: 0;
}

.el-button-group .el-button:first-child {
  border-top-left-radius: 4px;
  border-bottom-left-radius: 4px;
}

.el-button-group .el-button:last-child {
  border-top-right-radius: 4px;
  border-bottom-right-radius: 4px;
}
</style>