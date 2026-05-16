<template>
  <div class="h-[calc(100vh-120px)] flex flex-col gap-4 overflow-hidden">
    <!-- Top Mode Switcher -->
    <div class="bg-white p-2 rounded-xl shadow-sm border border-gray-100 flex justify-center items-center relative">
      <el-radio-group v-model="viewMode" size="small">
        <el-radio-button label="editor">教研编辑模式</el-radio-button>
        <el-radio-button label="map">全景地图模式</el-radio-button>
      </el-radio-group>
      
      <div v-if="viewMode === 'map'" class="absolute right-4 text-[10px] text-gray-400 italic">
        * 提示：点击节点定位，双击进入编辑
      </div>
    </div>

    <div class="flex-1 flex gap-4 overflow-hidden">
      <!-- Left: Knowledge Tree (Common for both modes) -->
      <div class="w-80 flex flex-col gap-4 shrink-0">
        <!-- Knowledge Tree Card -->
        <div class="flex-1 bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col overflow-hidden min-h-0">
          <div class="p-4 border-b border-gray-50 flex justify-between items-center">
            <h3 class="font-bold text-gray-700 flex items-center">
              <el-icon class="mr-2 text-indigo-600"><Operation /></el-icon> 知识体系
            </h3>
            <el-button type="primary" link @click="openCreateKPDialog(null)">
              <el-icon><Plus /></el-icon>
            </el-button>
          </div>
          <div class="p-2 flex-1 overflow-y-auto custom-scrollbar">
            <el-tree
              :data="kpTree"
              :props="defaultProps"
              highlight-current
              node-key="_id"
              @node-click="handleNodeClick"
              default-expand-all
              class="kp-tree"
            >
              <template #default="{ node, data }">
                <span class="flex items-center justify-between w-full pr-2 group text-xs">
                  <span class="truncate pr-2">{{ node.label }}</span>
                  <span class="opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <el-button type="primary" link @click.stop="openCreateKPDialog(data)">
                      <el-icon :size="12"><Plus /></el-icon>
                    </el-button>
                    <el-button type="danger" link @click.stop="deleteKP(data)">
                      <el-icon :size="12"><Delete /></el-icon>
                    </el-button>
                  </span>
                </span>
              </template>
            </el-tree>
          </div>
        </div>

        <!-- Task Queue Card -->
        <div class="h-64 bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col overflow-hidden">
          <div class="p-3 border-b border-gray-50 flex justify-between items-center bg-indigo-50/30">
            <h3 class="text-xs font-bold text-indigo-900 flex items-center">
              <el-icon class="mr-1.5 animate-pulse"><Loading v-if="activeTasks.length" /><List v-else /></el-icon> 任务队列
            </h3>
            <el-button 
              v-if="activeTasks.length" 
              type="danger" 
              link 
              size="small" 
              @click="clearTaskQueue"
              class="!text-[10px]"
            >
              一键清除
            </el-button>
          </div>
          <div class="flex-1 overflow-y-auto p-2 custom-scrollbar">
            <div v-if="activeTasks.length === 0" class="h-full flex flex-col items-center justify-center text-gray-300 text-[10px] italic">
              <p>暂无正在进行的任务</p>
            </div>
            <div v-else class="space-y-2">
              <div 
                v-for="task in activeTasks" 
                :key="task._id"
                class="p-2 rounded bg-gray-50 border border-gray-100 relative overflow-hidden"
              >
                <div class="flex justify-between items-center mb-1.5 relative z-10">
                  <span class="text-[10px] font-bold text-gray-600 truncate mr-2">解析: {{ task._id.slice(-6) }}</span>
                  <el-tag size="small" type="primary" class="!px-1 !h-4 !leading-[14px] !text-[9px]">{{ task.progress }}%</el-tag>
                </div>
                <el-progress 
                  :percentage="task.progress" 
                  :show-text="false" 
                  :stroke-width="4" 
                  :indeterminate="task.status === 'processing' && task.progress === 0"
                  color="#6366f1"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Right: View Content (Dynamic) -->
      <div class="flex-1 flex gap-4 overflow-hidden min-w-0">
        <!-- Editor Mode -->
        <template v-if="viewMode === 'editor'">
          <div class="flex-1 bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col min-w-0">
            <div v-if="selectedKP" class="flex flex-col h-full overflow-hidden">
              <div class="p-4 border-b border-gray-50 flex justify-between items-center bg-gray-50/30">
                <div>
                  <h2 class="text-lg font-black text-gray-800">{{ selectedKP.name }}</h2>
                  <p class="text-[10px] text-gray-400 uppercase tracking-widest mt-0.5">Knowledge Point Detail</p>
                </div>
                <div class="flex gap-2">
                  <el-upload
                    action="/api/bank-questions/parse-word"
                    :show-file-list="false"
                    :on-success="handleParseSuccess"
                    :before-upload="beforeWordUpload"
                    :data="{ kpId: selectedKP._id }"
                  >
                    <el-button type="warning" plain :loading="parsing" size="small">
                      <el-icon class="mr-1"><MagicStick /></el-icon> AI 智能解析导入
                    </el-button>
                  </el-upload>
                  <el-button type="primary" :loading="saving" @click="saveKP" size="small">保存修改</el-button>
                </div>
              </div>
              
              <div class="flex-1 overflow-y-auto p-6 space-y-8 custom-scrollbar">
                <!-- Basic Info -->
                <div class="grid grid-cols-2 gap-4">
                  <el-form-item label="知识点名称" label-position="top" class="!mb-0">
                    <el-input v-model="selectedKP.name" />
                  </el-form-item>
                  <el-form-item label="排序权重" label-position="top" class="!mb-0">
                    <el-input-number v-model="selectedKP.order" :min="0" class="!w-full" />
                  </el-form-item>
                </div>

                <!-- Core Concepts -->
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center">
                      <el-icon class="mr-1.5 text-indigo-500"><Document /></el-icon> 核心概念 / 知识梳理
                    </h4>
                    <div class="flex items-center gap-2">
                      <el-button size="small" link type="primary" @click="openFullPreview('核心概念 / 知识梳理', selectedKP.coreConcepts)">
                        <el-icon class="mr-1"><FullScreen /></el-icon> 弹窗查看
                      </el-button>
                      <el-tag size="small" type="info" effect="plain">Markdown & LaTeX</el-tag>
                    </div>
                  </div>
                  <div class="flex flex-col gap-3">
                    <el-input
                      v-model="selectedKP.coreConcepts"
                      type="textarea"
                      :rows="6"
                      placeholder="在此输入知识梳理内容..."
                      class="content-editor"
                    />
                    <div class="preview-panel rounded-lg border bg-indigo-50/20 p-4 max-h-[400px] overflow-y-auto">
                      <div class="text-[10px] text-indigo-400 font-bold uppercase mb-2 flex items-center">
                        <el-icon class="mr-1"><View /></el-icon> LaTeX 预览
                      </div>
                      <MarkdownRenderer :content="selectedKP.coreConcepts || '*未填写内容*'" />
                    </div>
                  </div>
                </div>

                <!-- Solving Tips -->
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center">
                      <el-icon class="mr-1.5 text-orange-500"><MagicStick /></el-icon> 解题思想与技巧
                    </h4>
                    <el-button size="small" link type="primary" @click="openFullPreview('解题思想与技巧', selectedKP.solvingTips)">
                      <el-icon class="mr-1"><FullScreen /></el-icon> 弹窗查看
                    </el-button>
                  </div>
                  <div class="flex flex-col gap-3">
                    <el-input
                      v-model="selectedKP.solvingTips"
                      type="textarea"
                      :rows="4"
                      placeholder="在此输入解题思想与技巧..."
                      class="content-editor"
                    />
                    <div class="preview-panel rounded-lg border bg-orange-50/20 p-4 max-h-[300px] overflow-y-auto">
                      <div class="text-[10px] text-orange-400 font-bold uppercase mb-2 flex items-center">
                        <el-icon class="mr-1"><View /></el-icon> LaTeX 预览
                      </div>
                      <MarkdownRenderer :content="selectedKP.solvingTips || '*未填写内容*'" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div v-else class="flex-1 flex flex-col items-center justify-center text-gray-400">
              <el-icon size="48" class="mb-4"><Guide /></el-icon>
              <p>请从左侧选择一个知识点以开始编辑</p>
            </div>
          </div>

          <!-- Right: Related Questions -->
          <div class="w-96 bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col shrink-0 overflow-hidden">
            <div class="p-4 border-b border-gray-50 flex justify-between items-center">
              <h3 class="font-bold text-gray-700 flex items-center text-sm">
                <el-icon class="mr-2 text-indigo-600"><Files /></el-icon> 典型题型
              </h3>
              <el-button type="primary" link @click="goToBank" size="small">查看题库</el-button>
            </div>
            <div class="p-4 flex-1 overflow-y-auto space-y-4 custom-scrollbar bg-gray-50/30">
              <div v-if="!selectedKP" class="text-center text-gray-300 py-20 italic text-sm">
                未选择知识点
              </div>
              <template v-else-if="relatedQuestions.length > 0">
                <el-card 
                  v-for="q in relatedQuestions" 
                  :key="q._id" 
                  shadow="hover" 
                  class="question-mini-card"
                >
                  <div class="flex justify-between items-start mb-2">
                    <el-tag size="small" type="warning" effect="plain">{{ q.categoryTag || '基础题型' }}</el-tag>
                    <el-rate v-model="q.difficulty" disabled :max="5" size="small" class="mini-rate" />
                  </div>
                  <div class="text-[11px] text-gray-600 line-clamp-3 mb-2">
                    <MathRenderer :formula="q.content" inline />
                  </div>
                  <div class="flex justify-end">
                    <el-button size="small" link type="primary" @click="viewQuestion(q)">查看详解</el-button>
                  </div>
                </el-card>
              </template>
              <div v-else class="text-center text-gray-300 py-20 italic text-sm">
                该知识点下暂无题库例题
              </div>
            </div>
          </div>
        </template>

        <!-- Map Mode -->
        <div v-else class="flex-1 bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col relative">
          <div ref="chartRef" class="w-full h-full"></div>
          
          <!-- Node Tooltip (Custom) -->
          <div v-if="hoverNode" class="absolute bottom-6 left-6 right-6 bg-white/90 backdrop-blur border border-indigo-100 rounded-xl p-4 shadow-xl z-20 flex gap-6 pointer-events-none animate-in fade-in slide-in-from-bottom-2">
            <div class="flex-1">
              <h4 class="font-bold text-indigo-900 mb-1">{{ hoverNode.name }}</h4>
              <p class="text-xs text-gray-500 line-clamp-2">{{ hoverNode.description || '暂无描述' }}</p>
            </div>
            <div class="flex gap-4 shrink-0 border-l pl-6 border-indigo-50">
              <div class="text-center">
                <div class="text-[10px] text-gray-400 uppercase font-bold">难度</div>
                <div class="text-sm font-bold text-gray-700">{{ hoverNode.difficulty || 3 }}</div>
              </div>
              <div class="text-center">
                <div class="text-[10px] text-gray-400 uppercase font-bold">题型数</div>
                <div class="text-sm font-bold text-gray-700">{{ hoverNode.questionCount || 0 }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <!-- Parse Result Dialog -->
    <el-dialog v-model="parseDialogVisible" title="AI 解析结果确认" width="1100px" fullscreen>
      <div v-if="parseResult" class="flex flex-col h-full overflow-hidden">
        <div class="flex-1 overflow-y-auto pr-2 space-y-6">
          <el-alert title="请仔细核对解析出的知识梳理和题目，确认无误后点击导入。" type="warning" show-icon :closable="false" />
          
          <el-row :gutter="20">
            <el-col :span="12">
              <h4 class="font-bold mb-2">知识梳理预览</h4>
              <div class="p-4 bg-gray-50 rounded border max-h-[400px] overflow-y-auto">
                <MarkdownRenderer :content="parseResult.knowledgePoint.coreConcepts" />
              </div>
            </el-col>
            <el-col :span="12">
              <h4 class="font-bold mb-2">解题思想预览</h4>
              <div class="p-4 bg-gray-50 rounded border max-h-[400px] overflow-y-auto">
                <MarkdownRenderer :content="parseResult.knowledgePoint.solvingTips" />
              </div>
            </el-col>
          </el-row>

          <h4 class="font-bold mb-2 text-indigo-600">识别出的题目 ({{ parseResult.questions.length }}道)</h4>
          <el-table :data="parseResult.questions" border stripe size="small" class="professional-table">
            <el-table-column label="题干预览" min-width="250">
              <template #default="{ row }">
                <div class="max-h-24 overflow-y-auto py-2">
                  <MathRenderer :formula="row.content" inline />
                </div>
              </template>
            </el-table-column>
            <el-table-column label="题型" prop="type" width="80" />
            <el-table-column label="答案" prop="answer" width="100" />
            <el-table-column label="思想方法" min-width="120">
              <template #default="{ row }">
                <div class="flex flex-wrap gap-1">
                  <el-tag v-for="m in row.methods" :key="m" size="small" type="success" effect="plain">{{ m }}</el-tag>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="思路分析" min-width="150">
              <template #default="{ row }">
                <div class="text-[10px] text-gray-500 line-clamp-2 italic">{{ row.thought || '无' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="80" fixed="right">
              <template #default="{ $index }">
                <el-button type="danger" link @click="parseResult.questions.splice($index, 1)">移除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
        <div class="pt-4 flex justify-end gap-2">
          <el-button @click="parseDialogVisible = false">放弃</el-button>
          <el-button type="success" :loading="importing" @click="confirmImport">确认导入到题库</el-button>
        </div>
      </div>
    </el-dialog>

    <!-- Create KP Dialog -->
    <el-dialog v-model="kpDialogVisible" title="创建知识点" width="400px">
      <el-form :model="newKPForm" label-width="80px">
        <el-form-item label="名称" required>
          <el-input v-model="newKPForm.name" placeholder="请输入知识点名称" />
        </el-form-item>
        <el-form-item label="父节点">
          <el-tag v-if="newKPForm.parentName" closable @close="newKPForm.parentId = null; newKPForm.parentName = ''">
            {{ newKPForm.parentName }}
          </el-tag>
          <span v-else class="text-gray-400 text-xs italic">顶级知识点</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="kpDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="createKP">确认创建</el-button>
      </template>
    </el-dialog>

    <!-- Question Viewer Dialog -->
    <el-dialog v-model="questionViewerVisible" title="题库例题详情" width="900px" append-to-body>
      <div v-if="viewingQuestion" class="space-y-6">
        <div class="flex justify-between items-center bg-gray-50 p-4 rounded-xl border border-gray-100">
          <div class="flex gap-4">
            <div class="text-center border-r pr-4">
              <div class="text-[10px] text-gray-400 uppercase font-bold">难度</div>
              <el-rate v-model="viewingQuestion.difficulty" disabled :max="5" size="small" />
            </div>
            <div v-if="viewingQuestion.origin" class="text-center">
              <div class="text-[10px] text-gray-400 uppercase font-bold">来源</div>
              <div class="text-sm font-bold text-gray-600">{{ viewingQuestion.origin }}</div>
            </div>
          </div>
          <div class="flex gap-2">
            <el-tag v-for="m in viewingQuestion.methods" :key="m" type="success" size="small" effect="plain"># {{ m }}</el-tag>
          </div>
        </div>

        <div class="space-y-4">
          <h4 class="text-xs font-bold text-indigo-600 uppercase tracking-widest flex items-center">
            <el-icon class="mr-1.5"><Document /></el-icon> 题干内容
          </h4>
          <div class="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
            <MathRenderer :formula="viewingQuestion.content" />
            
            <!-- Choice Options -->
            <div v-if="viewingQuestion.options && viewingQuestion.options.length > 0" class="mt-6 space-y-3 border-t pt-6 border-gray-100">
              <div v-for="(opt, idx) in viewingQuestion.options" :key="idx" class="flex gap-2 text-gray-700">
                <MathRenderer :formula="opt" inline />
              </div>
            </div>
          </div>
        </div>

        <div v-if="viewingQuestion.thought" class="space-y-4">
          <h4 class="text-xs font-bold text-orange-500 uppercase tracking-widest flex items-center">
            <el-icon class="mr-1.5"><Sunny /></el-icon> 思路分析 (Analyse)
          </h4>
          <div class="p-6 bg-orange-50/30 rounded-xl border border-orange-100">
            <MarkdownRenderer :content="viewingQuestion.thought" />
          </div>
        </div>

        <div class="space-y-4">
          <h4 class="text-xs font-bold text-emerald-600 uppercase tracking-widest flex items-center">
            <el-icon class="mr-1.5"><Finished /></el-icon> 详解与过程 (Method)
          </h4>
          <div class="p-6 rounded-xl border border-emerald-100 bg-emerald-50/30">
            <div class="mb-4 text-sm font-black text-emerald-700 underline underline-offset-4">
              标准答案: {{ viewingQuestion.answer }}
            </div>
            <MarkdownRenderer :content="viewingQuestion.analysis || viewingQuestion.answer" />
          </div>
        </div>
      </div>
    </el-dialog>

    <!-- Content Full Preview Dialog -->
    <el-dialog 
      v-model="fullPreviewVisible" 
      :title="fullPreviewTitle" 
      width="90%" 
      destroy-on-close
      append-to-body
      class="full-preview-dialog"
    >
      <div class="p-4 bg-white rounded-lg border min-h-[400px]">
        <MarkdownRenderer :content="fullPreviewContent" />
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, reactive, watch, nextTick, onUnmounted } from 'vue';
import axios from 'axios';
import { ElMessage, ElMessageBox } from 'element-plus';
import { 
  Operation, Plus, Delete, Document, 
  MagicStick, Files, Guide, Loading, List,
  FullScreen, View, Sunny, Finished
} from '@element-plus/icons-vue';
import MarkdownRenderer from '../components/MarkdownRenderer.vue';
import MathRenderer from '../components/MathRenderer.vue';
import { useRouter } from 'vue-router';
import * as echarts from 'echarts';

const router = useRouter();

// State
const viewMode = ref('editor'); // 'editor' | 'map'
const kpTree = ref([]);
const activeTasks = ref<any[]>([]);
const selectedKP = ref<any>(null);
const relatedQuestions = ref<any[]>([]);
const saving = ref(false);
const kpDialogVisible = ref(false);
const questionViewerVisible = ref(false);
const viewingQuestion = ref<any>(null);

const fullPreviewVisible = ref(false);
const fullPreviewTitle = ref('');
const fullPreviewContent = ref('');

const openFullPreview = (title: string, content: string) => {
  fullPreviewTitle.value = title;
  fullPreviewContent.value = content || '*暂无内容*';
  fullPreviewVisible.value = true;
};

const parsing = ref(false);
const parseDialogVisible = ref(false);
const parseResult = ref<any>(null);
const importing = ref(false);

const chartRef = ref<HTMLElement | null>(null);
let myChart: echarts.ECharts | null = null;
const hoverNode = ref<any>(null);

const defaultProps = {
  children: 'children',
  label: 'name',
};

const newKPForm = reactive({
  name: '',
  parentId: null as string | null,
  parentName: '',
});

// Watch viewMode to init chart
watch(viewMode, (newVal) => {
  if (newVal === 'map') {
    nextTick(() => initChart());
  }
});

// Methods
const initChart = () => {
  if (!chartRef.value || kpTree.value.length === 0) return;
  
  if (myChart) myChart.dispose();
  myChart = echarts.init(chartRef.value);
  
  const data = kpTree.value.map(node => transformNodeForChart(node));
  
  const option = {
    tooltip: {
      trigger: 'item',
      triggerOn: 'mousemove'
    },
    series: [
      {
        type: 'tree',
        data: [{ name: '2026 高考数学知识图谱', children: data }],
        top: '10%',
        left: '15%',
        bottom: '10%',
        right: '20%',
        symbolSize: 10,
        label: {
          position: 'left',
          verticalAlign: 'middle',
          align: 'right',
          fontSize: 12,
          fontWeight: 'bold'
        },
        leaves: {
          label: {
            position: 'right',
            verticalAlign: 'middle',
            align: 'left'
          }
        },
        emphasis: {
          focus: 'descendant'
        },
        expandAndCollapse: true,
        animationDuration: 550,
        animationDurationUpdate: 750,
        lineStyle: {
          width: 2,
          curveness: 0.5,
          color: '#c7d2fe'
        },
        itemStyle: {
          color: '#6366f1',
          borderColor: '#4338ca'
        }
      }
    ]
  };

  myChart.setOption(option);
  
  myChart.on('click', (params: any) => {
    if (params.data && params.data._id) {
      const data = findNodeInTree(kpTree.value, params.data._id);
      if (data) {
        handleNodeClick(data);
        // If double click or specific action, switch to editor?
        // For now, just show tooltip
        hoverNode.value = data;
      }
    }
  });
};

const transformNodeForChart = (node: any) => {
  return {
    ...node,
    name: node.name,
    children: node.children?.map((c: any) => transformNodeForChart(c)) || []
  };
};

const findNodeInTree = (nodes: any[], id: string): any => {
  for (const node of nodes) {
    if (node._id === id) return node;
    if (node.children) {
      const found = findNodeInTree(node.children, id);
      if (found) return found;
    }
  }
  return null;
};

const beforeWordUpload = (file: File) => {
  const isDocx = file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (!isDocx) ElMessage.error('只能上传 .docx 格式的 Word 文档');
  if (isDocx) parsing.value = true;
  return isDocx;
};

const handleParseSuccess = async (res: any) => {
  const taskId = res.taskId;
  if (!taskId) return;
  
  parsing.value = true;
  pollTaskStatus(taskId);
};

const pollTaskStatus = async (taskId: string) => {
  try {
    const res = await axios.get(`/api/bank-questions/task/${taskId}`);
    const task = res.data;

    if (task.status === 'completed') {
      parsing.value = false;
      parseResult.value = task.result;
      parseDialogVisible.value = true;
    } else if (task.status === 'failed') {
      parsing.value = false;
      ElMessage.error(`AI 解析失败: ${task.error}`);
    } else {
      // Continue polling
      setTimeout(() => pollTaskStatus(taskId), 3000);
    }
  } catch (error) {
    parsing.value = false;
    ElMessage.error('轮询任务状态失败');
  }
};

const confirmImport = async () => {
  if (!selectedKP.value || !parseResult.value) return;
  
  importing.value = true;
  try {
    // 1. Update KP Content
    const kpPayload = {
      ...selectedKP.value,
      coreConcepts: parseResult.value.knowledgePoint.coreConcepts,
      solvingTips: parseResult.value.knowledgePoint.solvingTips,
    };
    await axios.put(`/api/knowledge-points/${selectedKP.value._id}`, kpPayload);
    
    // 2. Batch Import Questions
    await axios.post('/api/bank-questions/batch-import', {
      kpId: selectedKP.value._id,
      questions: parseResult.value.questions
    });

    ElMessage.success('导入成功：知识点已更新，题库已同步。');
    parseDialogVisible.value = false;
    
    // Refresh local data
    selectedKP.value.coreConcepts = kpPayload.coreConcepts;
    selectedKP.value.solvingTips = kpPayload.solvingTips;
    fetchRelatedQuestions(selectedKP.value._id);
  } catch (error) {
    ElMessage.error('导入失败');
  } finally {
    importing.value = false;
  }
};

const fetchTree = async () => {
  try {
    const res = await axios.get('/api/knowledge-points/tree');
    kpTree.value = res.data;
  } catch (error) {
    ElMessage.error('获取知识树失败');
  }
};

const handleNodeClick = async (data: any) => {
  selectedKP.value = { ...data };
  fetchRelatedQuestions(data._id);
};

const fetchRelatedQuestions = async (kpId: string) => {
  try {
    const res = await axios.get(`/api/bank-questions?kpId=${kpId}`);
    relatedQuestions.value = res.data;
  } catch (error) {
    console.error('Fetch related questions failed', error);
  }
};

const openCreateKPDialog = (parent: any) => {
  newKPForm.name = '';
  if (parent) {
    newKPForm.parentId = parent._id;
    newKPForm.parentName = parent.name;
  } else {
    newKPForm.parentId = null;
    newKPForm.parentName = '';
  }
  kpDialogVisible.value = true;
};

const createKP = async () => {
  if (!newKPForm.name) return ElMessage.warning('名称必填');
  try {
    const payload = {
      name: newKPForm.name,
      parentId: newKPForm.parentId,
      level: newKPForm.parentId ? 2 : 1 // Simple 2-level logic for now
    };
    await axios.post('/api/knowledge-points', payload);
    ElMessage.success('创建成功');
    kpDialogVisible.value = false;
    fetchTree();
  } catch (error) {
    ElMessage.error('创建失败');
  }
};

const saveKP = async () => {
  if (!selectedKP.value) return;
  saving.value = true;
  try {
    const { _id, children, ...payload } = selectedKP.value;
    await axios.put(`/api/knowledge-points/${_id}`, payload);
    ElMessage.success('保存成功');
    fetchTree();
  } catch (error) {
    ElMessage.error('保存失败');
  } finally {
    saving.value = false;
  }
};

const deleteKP = (data: any) => {
  ElMessageBox.confirm(`确定删除知识点 "${data.name}" 及其子节点吗？`, '警告', {
    type: 'warning'
  }).then(async () => {
    try {
      await axios.delete(`/api/knowledge-points/${data._id}`);
      ElMessage.success('删除成功');
      if (selectedKP.value?._id === data._id) selectedKP.value = null;
      fetchTree();
    } catch (error) {
      ElMessage.error('删除失败');
    }
  });
};

const viewQuestion = (q: any) => {
  viewingQuestion.value = q;
  questionViewerVisible.value = true;
};

const goToBank = () => {
  router.push({ name: 'QuestionBank', query: { kpId: selectedKP.value?._id } });
};

const fetchActiveTasks = async () => {
  try {
    const res = await axios.get('/api/bank-questions/tasks/active');
    activeTasks.value = res.data;
  } catch (error) {
    console.error('Fetch active tasks failed');
  }
};

const clearTaskQueue = async () => {
  try {
    await ElMessageBox.confirm('确定清除队列中的所有未完成任务吗？', '提示', {
      type: 'warning'
    });
    await axios.post('/api/bank-questions/tasks/clear');
    ElMessage.success('队列已清空');
    fetchActiveTasks();
  } catch (error) {
    if (error !== 'cancel') ElMessage.error('操作失败');
  }
};

let taskTimer: any = null;

onMounted(() => {
  fetchTree();
  fetchActiveTasks();
  taskTimer = setInterval(fetchActiveTasks, 5000);
});

onUnmounted(() => {
  if (taskTimer) clearInterval(taskTimer);
});
</script>

<style scoped>
.content-editor :deep(.el-textarea__inner) {
  font-family: monospace;
  font-size: 13px;
  background-color: #fcfcfc;
}
.preview-panel {
  font-size: 14px;
  line-height: 1.6;
}
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: #e5e7eb;
  border-radius: 4px;
}
.kp-tree :deep(.el-tree-node__content) {
  height: 36px;
  border-radius: 6px;
  margin: 1px 0;
}
.question-mini-card {
  border-radius: 10px;
  border: 1px solid #f3f4f6;
}
.question-mini-card :deep(.el-card__body) {
  padding: 12px;
}
.mini-rate :deep(.el-rate__icon) {
  font-size: 12px;
  margin-right: 2px;
}
.animate-in {
  animation: animate-in 0.3s ease-out;
}
@keyframes animate-in {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>
