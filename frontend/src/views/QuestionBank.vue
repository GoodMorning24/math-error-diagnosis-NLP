<template>
  <div class="space-y-6">
    <!-- Header & Filters -->
    <div class="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
      <div class="flex justify-between items-center mb-6">
        <div>
          <h1 class="text-2xl font-black text-gray-900">原子题库</h1>
          <p class="text-xs text-gray-400 uppercase tracking-widest mt-1">Atomic Question Bank Management</p>
        </div>
        <div class="flex gap-2">
          <el-button type="danger" plain @click="cleanupUnlinked">
            <el-icon class="mr-1"><Delete /></el-icon> 清理孤立题目
          </el-button>
          <el-button type="primary" size="large" @click="openCreateDialog">
            <el-icon class="mr-2"><Plus /></el-icon> 新增题目
          </el-button>
        </div>
      </div>

      <div class="flex flex-wrap gap-4">
        <el-input
          v-model="filters.keyword"
          placeholder="搜索题干或解析..."
          class="!w-64"
          clearable
          @change="fetchQuestions"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>

        <el-tree-select
          v-model="filters.kpId"
          :data="kpTree"
          :props="{ label: 'name', value: '_id' }"
          placeholder="按知识点筛选"
          class="!w-64"
          clearable
          check-strictly
          @change="fetchQuestions"
        />

        <el-select v-model="filters.difficulty" placeholder="难度" class="!w-32" clearable @change="fetchQuestions">
          <el-option v-for="i in 5" :key="i" :label="i + '星'" :value="i" />
        </el-select>

        <el-button @click="resetFilters">重置</el-button>
      </div>
    </div>

    <!-- Questions Grid -->
    <div v-loading="loading" class="grid grid-cols-1 xl:grid-cols-2 gap-6 pb-20">
      <el-card 
        v-for="q in questions" 
        :key="q._id" 
        shadow="hover" 
        class="question-card border-gray-100 hover:border-indigo-200 transition-all !rounded-2xl overflow-hidden"
      >
        <!-- Card Header: Metadata & Actions -->
        <div class="flex justify-between items-start mb-4">
          <div class="space-y-1.5">
            <div class="flex items-center gap-2">
              <el-tag size="small" effect="dark" type="primary" class="!border-none">{{ getTypeLabel(q.type) }}</el-tag>
              <el-tag v-if="q.categoryTag" size="small" type="warning" effect="plain" class="!bg-orange-50">{{ q.categoryTag }}</el-tag>
            </div>
            <div v-if="q.origin" class="text-[10px] text-gray-400 font-medium flex items-center">
              <el-icon class="mr-1"><Location /></el-icon> {{ q.origin }}
            </div>
          </div>
          <div class="flex items-center gap-3">
            <el-rate v-model="q.difficulty" disabled :max="5" size="small" class="mini-rate" />
            <el-button-group>
              <el-button size="small" :icon="Edit" @click="editQuestion(q)" />
              <el-button size="small" type="danger" plain :icon="Delete" @click="deleteQuestion(q)" />
            </el-button-group>
          </div>
        </div>

        <!-- Content Area -->
        <div class="bg-gray-50/50 p-5 rounded-xl mb-4 border border-gray-100/50">
          <div class="text-gray-800 leading-relaxed mb-4">
            <MathRenderer :formula="q.content" />
          </div>
          
          <!-- Options Grid -->
          <div v-if="q.options && q.options.length" class="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4 border-t border-dashed border-gray-200 pt-4">
            <div v-for="(opt, idx) in q.options" :key="idx" class="flex items-start gap-2 text-xs text-gray-600">
              <span class="font-bold text-indigo-400 shrink-0">{{ String.fromCharCode(65 + idx) }}.</span>
              <MathRenderer :formula="opt" inline />
            </div>
          </div>
        </div>

        <!-- Methods & Knowledge Points -->
        <div class="flex flex-wrap gap-2 mb-4">
          <el-tag v-for="m in q.methods" :key="m" size="small" type="success" effect="light" class="!rounded-full !border-none">
            # {{ m }}
          </el-tag>
          <el-tag v-for="kp in q.knowledgePoints" :key="kp._id" size="small" type="info" effect="plain" class="!rounded-full !bg-gray-100 !text-gray-500 !border-none">
            {{ kp.name }}
          </el-tag>
        </div>

        <!-- Footer -->
        <div class="flex justify-between items-center pt-4 border-t border-gray-50">
          <span class="text-[10px] text-gray-300 italic">ID: {{ q._id.slice(-8) }} · {{ formatDate(q.updatedAt) }}</span>
          <el-button type="primary" link class="!font-bold" @click="viewDetails(q)">
            查看思路与详解 <el-icon class="ml-1"><ArrowRight /></el-icon>
          </el-button>
        </div>
      </el-card>
    </div>

    <el-empty v-if="!loading && questions.length === 0" description="没有找到符合条件的题目" />

    <!-- Create/Edit Dialog -->
    <el-dialog 
      v-model="dialogVisible" 
      :title="isEdit ? '编辑原子题目' : '录入新题目'"
      width="1100px" 
      destroy-on-close
      class="question-dialog"
    >
      <el-form :model="form" label-position="top">
        <el-row :gutter="30">
          <!-- Left Column: Main Content -->
          <el-col :span="15">
            <el-form-item label="题干内容 (支持 LaTeX)" required>
              <el-input v-model="form.content" type="textarea" :rows="5" placeholder="输入题目正文..." />
              <div class="mt-2 p-4 bg-gray-50 rounded-lg border border-gray-100 min-h-[80px]">
                <MathRenderer :formula="form.content || '*题干预览区域*'" />
              </div>
            </el-form-item>

            <el-form-item label="思路分析 (Analyse)">
              <el-input v-model="form.thought" type="textarea" :rows="3" placeholder="简述解题突破口..." />
            </el-form-item>

            <el-form-item label="解题过程 (Method)">
              <el-input v-model="form.analysis" type="textarea" :rows="8" placeholder="输入详细推导步骤..." />
              <div class="mt-2 p-4 bg-emerald-50/20 rounded-lg border border-emerald-50 min-h-[100px]">
                <MarkdownRenderer :content="form.analysis || '*解析预览区域*'" />
              </div>
            </el-form-item>
          </el-col>

          <!-- Right Column: Metadata -->
          <el-col :span="9">
            <div class="bg-gray-50 p-6 rounded-2xl space-y-4 border border-gray-100">
              <el-form-item label="题型" required>
                <el-radio-group v-model="form.type" size="small">
                  <el-radio-button label="choice">单选</el-radio-button>
                  <el-radio-button label="multiple_choice">多选</el-radio-button>
                  <el-radio-button label="fill">填空</el-radio-button>
                  <el-radio-button label="essay">解答</el-radio-button>
                </el-radio-group>
              </el-form-item>

              <el-form-item v-if="form.type === 'choice' || form.type === 'multiple_choice'" label="选项列表 (每行一个)">
                <el-input 
                  v-model="optionsEditor" 
                  type="textarea" 
                  :rows="4" 
                  placeholder="示例：&#10;A. 1&#10;B. 2&#10;C. 3&#10;D. 4" 
                  @input="syncOptions"
                />
              </el-form-item>

              <el-form-item label="标准答案" required>
                <el-input v-model="form.answer" placeholder="选择题填字母，填空题填具体值" />
              </el-form-item>

              <el-form-item label="思想方法 (Topics)">
                <el-select
                  v-model="form.methods"
                  multiple
                  filterable
                  allow-create
                  default-first-option
                  placeholder="输入或选择思想方法"
                  class="w-full"
                >
                  <el-option label="数形结合" value="数形结合" />
                  <el-option label="分类讨论" value="分类讨论" />
                  <el-option label="方程思想" value="方程思想" />
                  <el-option label="转化思想" value="转化思想" />
                  <el-option label="数学运算" value="数学运算" />
                  <el-option label="逻辑推理" value="逻辑推理" />
                </el-select>
              </el-form-item>

              <el-form-item label="题目来源">
                <el-input v-model="form.origin" placeholder="如：2024·北京·期末" />
              </el-form-item>

              <el-form-item label="难度评估">
                <el-rate v-model="form.difficulty" :max="5" show-score text-color="#ff9900" />
              </el-form-item>

              <el-form-item label="关联知识点">
                <el-tree-select
                  v-model="form.knowledgePoints"
                  :data="kpTree"
                  multiple
                  :props="{ label: 'name', value: '_id' }"
                  placeholder="搜索或选择知识点"
                  class="w-full"
                  collapse-tags
                  check-strictly
                />
              </el-form-item>
            </div>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false" size="large">取消</el-button>
        <el-button type="primary" :loading="saving" size="large" @click="saveQuestion">确认同步入库</el-button>
      </template>
    </el-dialog>

    <!-- Detail Viewer -->
    <el-dialog v-model="viewerVisible" title="题目全维度详解" width="950px" class="detail-viewer-dialog">
      <div v-if="selectedQuestion" class="space-y-8">
        <!-- Metadata Header -->
        <div class="flex justify-between items-center bg-indigo-50/30 p-5 rounded-2xl border border-indigo-100">
          <div class="flex gap-6">
            <div class="text-center border-r border-indigo-100 pr-6">
              <div class="text-[10px] text-indigo-400 uppercase font-black mb-1">Question Type</div>
              <div class="font-bold text-gray-700 uppercase">{{ getTypeLabel(selectedQuestion.type) }}</div>
            </div>
            <div class="text-center border-r border-indigo-100 pr-6">
              <div class="text-[10px] text-indigo-400 uppercase font-black mb-1">Difficulty</div>
              <el-rate v-model="selectedQuestion.difficulty" disabled :max="5" size="small" />
            </div>
            <div v-if="selectedQuestion.origin" class="text-center">
              <div class="text-[10px] text-indigo-400 uppercase font-black mb-1">Source Context</div>
              <div class="text-sm font-bold text-gray-600">{{ selectedQuestion.origin }}</div>
            </div>
          </div>
          <div class="flex gap-2">
            <el-tag v-for="m in selectedQuestion.methods" :key="m" type="success" size="small" effect="plain" class="!rounded-md"># {{ m }}</el-tag>
          </div>
        </div>

        <!-- Body: Question + Options -->
        <div class="space-y-4">
          <h4 class="text-xs font-bold text-indigo-600 uppercase tracking-widest flex items-center">
            <el-icon class="mr-2"><Document /></el-icon> 题干与选项
          </h4>
          <div class="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm relative overflow-hidden">
            <div class="absolute top-0 left-0 w-1 h-full bg-indigo-500"></div>
            <div class="text-lg text-gray-800 leading-relaxed mb-8">
              <MathRenderer :formula="selectedQuestion.content" />
            </div>
            
            <div v-if="selectedQuestion.options && selectedQuestion.options.length" class="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-gray-50 pt-8">
              <div v-for="(opt, idx) in selectedQuestion.options" :key="idx" class="flex gap-3 text-gray-700 bg-gray-50/50 p-3 rounded-lg border border-transparent hover:border-indigo-100 transition-colors">
                <span class="font-black text-indigo-400">{{ String.fromCharCode(65 + idx) }}.</span>
                <MathRenderer :formula="opt" inline />
              </div>
            </div>
          </div>
        </div>

        <!-- Analysis: Thought -->
        <div v-if="selectedQuestion.thought" class="space-y-4">
          <h4 class="text-xs font-bold text-orange-500 uppercase tracking-widest flex items-center">
            <el-icon class="mr-2"><Sunny /></el-icon> 思路分析 (Analyse)
          </h4>
          <div class="p-6 bg-orange-50/30 rounded-2xl border border-orange-100 relative">
            <div class="text-orange-800 leading-loose">
              <MarkdownRenderer :content="selectedQuestion.thought" />
            </div>
          </div>
        </div>

        <!-- Method: Detailed Steps -->
        <div class="space-y-4">
          <h4 class="text-xs font-bold text-emerald-600 uppercase tracking-widest flex items-center">
            <el-icon class="mr-2"><Finished /></el-icon> 详解与过程 (Method)
          </h4>
          <div class="p-8 bg-emerald-50/20 rounded-2xl border border-emerald-100 relative">
            <div class="flex items-center gap-3 mb-6">
              <span class="text-xs font-black text-white bg-emerald-500 px-3 py-1 rounded-full uppercase tracking-tighter">Correct Answer</span>
              <span class="text-xl font-black text-emerald-700">{{ selectedQuestion.answer }}</span>
            </div>
            <div class="text-gray-700 leading-loose">
              <MarkdownRenderer :content="selectedQuestion.analysis || selectedQuestion.answer" />
            </div>
          </div>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, reactive } from 'vue';
import { useRoute } from 'vue-router';
import axios from 'axios';
import { ElMessage, ElMessageBox } from 'element-plus';
import { 
  Plus, Search, Edit, Delete, 
  InfoFilled, Location, Sunny, Finished, Document,
  ArrowRight
} from '@element-plus/icons-vue';
import MathRenderer from '../components/MathRenderer.vue';
import MarkdownRenderer from '../components/MarkdownRenderer.vue';
import dayjs from 'dayjs';
import md5 from 'md5';

const route = useRoute();

// State
const questions = ref<any[]>([]);
const kpTree = ref([]);
const loading = ref(false);
const dialogVisible = ref(false);
const isEdit = ref(false);
const saving = ref(false);
const viewerVisible = ref(false);
const selectedQuestion = ref<any>(null);
const optionsEditor = ref('');

const filters = reactive({
  keyword: '',
  kpId: (route.query.kpId as string) || '',
  difficulty: null,
});

const form = reactive({
  _id: '',
  content: '',
  type: 'choice',
  answer: '',
  thought: '',
  analysis: '',
  knowledgePoints: [] as string[],
  options: [] as string[],
  methods: [] as string[],
  difficulty: 3,
  categoryTag: '',
  origin: '',
});

// Methods
const syncOptions = () => {
  form.options = optionsEditor.value.split('\n').map(o => o.trim()).filter(o => o);
};

const fetchQuestions = async () => {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    if (filters.keyword) params.append('keyword', filters.keyword);
    if (filters.kpId) params.append('kpId', filters.kpId);
    if (filters.difficulty) params.append('difficulty', String(filters.difficulty));

    const res = await axios.get(`/api/bank-questions?${params.toString()}`);
    questions.value = res.data;
  } catch (error) {
    ElMessage.error('获取题目失败');
  } finally {
    loading.value = false;
  }
};

const fetchKPTree = async () => {
  const res = await axios.get('/api/knowledge-points/tree');
  kpTree.value = res.data;
};

const resetFilters = () => {
  filters.keyword = '';
  filters.kpId = '';
  filters.difficulty = null;
  fetchQuestions();
};

const openCreateDialog = () => {
  isEdit.value = false;
  optionsEditor.value = '';
  Object.assign(form, {
    _id: '',
    content: '',
    type: 'choice',
    answer: '',
    thought: '',
    analysis: '',
    knowledgePoints: filters.kpId ? [filters.kpId] : [],
    options: [],
    methods: [],
    difficulty: 3,
    categoryTag: '',
    origin: '',
  });
  dialogVisible.value = true;
};

const editQuestion = (q: any) => {
  isEdit.value = true;
  optionsEditor.value = (q.options || []).join('\n');
  Object.assign(form, {
    ...q,
    knowledgePoints: q.knowledgePoints?.map((kp: any) => kp._id || kp) || [],
    options: q.options || [],
    methods: q.methods || [],
    origin: q.origin || ''
  });
  dialogVisible.value = true;
};

const saveQuestion = async () => {
  if (!form.content || !form.answer) return ElMessage.warning('题干和答案必填');
  
  saving.value = true;
  try {
    const payload = {
      ...form,
      md5: md5(form.content)
    };
    
    if (isEdit.value) {
      await axios.put(`/api/bank-questions/${form._id}`, payload);
    } else {
      await axios.post('/api/bank-questions', payload);
    }
    
    ElMessage.success('保存成功');
    dialogVisible.value = false;
    fetchQuestions();
  } catch (error) {
    ElMessage.error('保存失败');
  } finally {
    saving.value = false;
  }
};

const deleteQuestion = (q: any) => {
  ElMessageBox.confirm('确定从题库中永久删除此题目吗？', '严重警告', { type: 'danger' }).then(async () => {
    await axios.delete(`/api/bank-questions/${q._id}`);
    ElMessage.success('已删除');
    fetchQuestions();
  });
};

const cleanupUnlinked = () => {
  ElMessageBox.confirm(
    '确定要删除所有“没有关联任何知识点”的题目吗？此操作不可撤销。',
    '清理确认',
    {
      confirmButtonText: '立即清理',
      cancelButtonText: '取消',
      type: 'warning',
    }
  ).then(async () => {
    try {
      const res = await axios.delete('/api/bank-questions/cleanup/unlinked');
      ElMessage.success(`清理成功，共删除了 ${res.data.deletedCount || 0} 道题目`);
      fetchQuestions();
    } catch (error) {
      ElMessage.error('清理失败');
    }
  });
};

const viewDetails = (q: any) => {
  selectedQuestion.value = q;
  viewerVisible.value = true;
};

const getTypeLabel = (type: string) => {
  const map: any = { choice: '单选', multiple_choice: '多选', fill: '填空', essay: '解答' };
  return map[type] || type;
};

const formatDate = (date: string) => dayjs(date).format('YYYY-MM-DD');

onMounted(() => {
  fetchQuestions();
  fetchKPTree();
});
</script>

<style scoped>
.question-card {
  border-radius: 16px;
}
.question-dialog :deep(.el-dialog__body) {
  padding-top: 0;
}
.mini-rate :deep(.el-rate__icon) {
  font-size: 12px;
  margin-right: 2px;
}
</style>