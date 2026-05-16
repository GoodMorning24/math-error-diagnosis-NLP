<template>
  <div :id="`question-${question.number}`" class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden mb-6">
    <!-- Question Header -->
    <div class="bg-gray-50 px-6 py-3 border-b flex justify-between items-center">
      <div class="flex items-center space-x-3">
        <span class="bg-indigo-600 text-white px-2.5 py-0.5 rounded font-bold text-xs">第 {{ question.number }} 题</span>
        <span class="text-gray-500 text-xs font-medium">{{ typeLabel }}</span>
        <el-divider direction="vertical" />
        <span class="text-gray-900 font-bold text-sm">{{ question.maxScore }} 分</span>
      </div>
      <div class="text-sm">
         <el-tag v-if="studentAnswer" type="success" effect="plain" size="small">已答题</el-tag>
         <el-tag v-else type="info" effect="plain" size="small">待答题</el-tag>
      </div>
    </div>

    <div class="p-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
      <!-- Left side: Question and Student Answer -->
      <div class="space-y-6">
        <div>
          <h4 class="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center">
            <el-icon class="mr-1"><Document /></el-icon> 题目内容
          </h4>
          <div v-if="question.imageUrl" class="mb-3">
            <el-image
              :src="question.imageUrl"
              :preview-src-list="[question.imageUrl]"
              class="w-full rounded border border-gray-100 shadow-sm max-h-48"
              fit="contain"
            />
          </div>
          <div class="text-gray-800 bg-gray-50/50 p-4 rounded-lg border border-gray-100 text-sm leading-relaxed">
            <MathRenderer :formula="question.content" />
          </div>
        </div>

        <div>
          <h4 class="text-[10px] font-bold text-indigo-400 uppercase tracking-wider mb-2 flex items-center">
            <el-icon class="mr-1"><EditPen /></el-icon> 学生解答
          </h4>
          <div v-if="studentAnswer" class="space-y-3">
            <div v-if="studentAnswer.originalImageUrl" class="mb-3">
              <div class="text-[9px] text-indigo-300 font-bold uppercase mb-1 flex items-center">
                <el-icon class="mr-0.5"><Picture /></el-icon> 手写原迹
              </div>
              <el-image
                :src="studentAnswer.originalImageUrl"
                :preview-src-list="[studentAnswer.originalImageUrl]"
                class="w-full rounded border border-indigo-100 shadow-sm max-h-64"
                fit="contain"
              />
            </div>
            <div class="text-indigo-900 bg-indigo-50/30 p-4 rounded-lg border border-indigo-100/50 font-medium">
              <div class="text-[9px] text-indigo-300 font-bold uppercase mb-1" v-if="studentAnswer.originalImageUrl">识别结果</div>
              <MathRenderer :formula="studentAnswer.content || '无答案内容'" />
            </div>
          </div>
          <div v-else class="text-gray-400 italic bg-gray-50/50 p-4 rounded-lg border border-dashed text-sm">
            暂无解答
          </div>
        </div>

        <div v-if="question.standardAnswer">
          <h4 class="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-2 flex items-center">
            <el-icon class="mr-1"><CircleCheck /></el-icon> 标准答案
          </h4>
          <div class="text-emerald-900 bg-emerald-50/30 p-4 rounded-lg border border-emerald-100/50 font-bold">
             <MathRenderer :formula="question.standardAnswer" />
          </div>
        </div>
      </div>

      <!-- Right side: AI Grading Results -->
      <div class="space-y-4">
         <div class="flex justify-between items-center mb-2">
            <h4 class="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center">
               <el-icon class="mr-1"><Monitor /></el-icon> AI 批阅详情
            </h4>
            <div v-if="studentAnswer" class="flex gap-2">
               <el-button 
                  size="small" 
                  type="primary" 
                  plain 
                  @click="$emit('gradeSingle', question._id)"
                  class="!text-[10px] !px-2 !h-6"
               >
                  <el-icon class="mr-1"><VideoPlay /></el-icon>
                  {{ gradingResults.length > 0 ? '重新判题' : '开始判题' }}
               </el-button>
            </div>
         </div>
         
         <div v-if="!studentAnswer" class="py-12 text-center text-gray-400 bg-gray-50/50 rounded-lg border border-dashed">
            <p class="text-xs">等待学生提交答卷</p>
         </div>

         <div v-else-if="!gradingResults.length" class="py-12 text-center text-gray-400 bg-gray-50/50 rounded-lg border border-dashed">
            <el-icon class="text-xl mb-2"><Warning /></el-icon>
            <p class="text-xs">尚未进行 AI 判题</p>
         </div>

         <div v-else class="space-y-4">
            <div 
              v-for="(result, rIdx) in gradingResults" 
              :key="rIdx"
              class="border rounded-lg overflow-hidden transition-all shadow-sm"
              :class="result.score === question.maxScore ? 'border-emerald-100' : 'border-orange-100'"
            >
              <div class="px-4 py-2 flex justify-between items-center" :class="result.score === question.maxScore ? 'bg-emerald-50/50' : 'bg-orange-50/50'">
                <div class="flex items-center space-x-2">
                  <span class="font-bold text-xs text-gray-700 uppercase">
                    {{ result.llmProvider }}
                  </span>
                  <el-button 
                    size="small" 
                    link 
                    type="primary" 
                    @click="$emit('reGrade', question._id, result.llmProvider, result.llmModel)"
                  >
                    <el-icon class="text-xs"><Refresh /></el-icon>
                  </el-button>
                </div>
                <div class="flex items-center space-x-1">
                  <span class="text-base font-black" :class="result.score === question.maxScore ? 'text-emerald-600' : 'text-orange-600'">
                    {{ result.score }}
                  </span>
                  <span class="text-[10px] text-gray-400">/ {{ question.maxScore }}</span>
                </div>
              </div>
              
              <div class="p-3 bg-white">
                <div 
                  class="flex items-center gap-1 text-[10px] text-indigo-600 font-bold cursor-pointer hover:text-indigo-800 transition-colors mb-2"
                  @click="toggleDetail(result.llmProvider)"
                >
                  <el-icon class="transition-transform duration-200" :class="{ 'rotate-90': expandedDetails[result.llmProvider] }">
                    <ArrowRight />
                  </el-icon>
                  <span>批阅详情</span>
                </div>
                
                <div v-show="expandedDetails[result.llmProvider]" class="text-xs text-gray-600 space-y-3">
                  <div class="bg-gray-50 rounded p-3 border border-gray-100">
                    <div class="mb-1 text-[10px] font-bold text-gray-400 uppercase">批语</div>
                    <MarkdownRenderer :content="result.feedback" />
                  </div>
                  <div v-if="result.reasoning" class="bg-indigo-50/30 rounded p-3 border border-indigo-100/50 italic text-gray-500">
                    <div class="mb-1 text-[10px] font-bold text-indigo-300 uppercase">评分理由</div>
                    <MarkdownRenderer :content="result.reasoning" />
                  </div>
                </div>
              </div>
            </div>

            <!-- AI Solution History (Annotations) -->
            <div v-if="history.length > 0" class="mt-6 pt-6 border-t border-dashed border-gray-100">
               <h4 class="text-[10px] font-bold text-amber-500 uppercase tracking-wider mb-3 flex items-center">
                  <el-icon class="mr-1"><Guide /></el-icon> AI 标准解答参考
               </h4>
               <div class="space-y-3">
                  <div v-for="h in history" :key="h._id" class="border border-amber-100 rounded-lg overflow-hidden bg-amber-50/20">
                     <div class="px-3 py-1.5 bg-amber-50/50 flex justify-between items-center">
                        <span class="text-[10px] font-bold text-amber-700 uppercase">{{ h.provider }}</span>
                        <span class="text-[10px] text-amber-400">{{ formatDate(h.createdAt) }}</span>
                     </div>
                     <div class="p-3">
                        <div 
                          class="flex items-center gap-1 text-[10px] text-amber-600 font-bold cursor-pointer hover:text-amber-800 transition-colors mb-2"
                          @click="toggleAnnotation(h._id)"
                        >
                          <el-icon class="transition-transform duration-200" :class="{ 'rotate-90': expandedAnnotations[h._id] }">
                            <ArrowRight />
                          </el-icon>
                          <span>解析过程</span>
                        </div>
                        <div v-show="expandedAnnotations[h._id]" class="text-xs text-amber-900/80 mb-3 bg-white/50 p-2 rounded border border-amber-100/30">
                           <MarkdownRenderer :content="h.reasoning" />
                        </div>
                        <div class="bg-white rounded p-2 border border-amber-100 shadow-inner">
                           <div class="text-[10px] text-amber-300 font-bold uppercase mb-1">答案</div>
                           <div class="text-sm font-bold text-amber-900">
                              <MathRenderer :formula="h.answer" inline />
                           </div>
                        </div>
                     </div>
                  </div>
               </div>
            </div>
         </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { 
  Document, EditPen, CircleCheck, Monitor, 
  Warning, Refresh, ArrowRight, Guide, Picture, VideoPlay
} from '@element-plus/icons-vue';
import MathRenderer from './MathRenderer.vue';
import MarkdownRenderer from './MarkdownRenderer.vue';

const props = defineProps<{
  question: any;
  studentAnswer: any;
  gradingResults: any[];
  history: any[];
}>();

defineEmits(['reGrade', 'gradeSingle']);

const expandedDetails = ref<Record<string, boolean>>({});
const expandedAnnotations = ref<Record<string, boolean>>({});

const toggleDetail = (provider: string) => {
  expandedDetails.value[provider] = !expandedDetails.value[provider];
};

const toggleAnnotation = (id: string) => {
  expandedAnnotations.value[id] = !expandedAnnotations.value[id];
};

const typeLabel = computed(() => {
  const labels: Record<string, string> = {
    choice: '单选题',
    multiple_choice: '多选题',
    fill: '填空题',
    essay: '解答题'
  };
  return labels[props.question.type] || props.question.type;
});

const formatDate = (date: string) => {
  if (!date) return '';
  return new Date(date).toLocaleString('zh-CN', { 
    month: 'numeric', day: 'numeric', 
    hour: '2-digit', minute: '2-digit' 
  });
};
</script>
