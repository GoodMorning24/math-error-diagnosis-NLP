<template>
  <div class="prompt-template-config">
    <el-card>
      <template #header>
        <div class="card-header">
          <h2>Prompt 模板管理</h2>
          <el-button type="primary" @click="openCreateDialog">
            <el-icon><Plus /></el-icon>
            新建模板
          </el-button>
        </div>
      </template>

      <!-- Category Tabs -->
      <el-tabs v-model="activeCategory" @tab-change="handleCategoryChange">
        <el-tab-pane label="全部" name="all" />
        <el-tab-pane label="提取类" name="extraction" />
        <el-tab-pane label="分析类" name="analysis" />
      </el-tabs>

      <!-- Template Table -->
      <el-table :data="templates" v-loading="loading" border stripe>
        <el-table-column prop="name" label="模板名称" width="200" />
        <el-table-column prop="category" label="分类" width="120">
          <template #default="{ row }">
            <el-tag :type="row.category === 'extraction' ? 'success' : 'primary'">
              {{ row.category === 'extraction' ? '提取类' : '分析类' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="description" label="描述" show-overflow-tooltip />
        <el-table-column prop="variables" label="变量" width="200">
          <template #default="{ row }">
            <el-tag v-for="v in row.variables" :key="v" size="small" style="margin: 2px">
              {{ v }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openPreviewDialog(row)">
              预览
            </el-button>
            <el-button link type="primary" size="small" @click="openEditDialog(row)">
              编辑
            </el-button>
            <el-button link type="danger" size="small" @click="handleDelete(row)">
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- Create/Edit Dialog -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑模板' : '新建模板'"
      width="700px"
      @close="resetForm"
    >
      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="模板名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入模板名称" />
        </el-form-item>
        <el-form-item label="分类" prop="category">
          <el-select v-model="form.category" placeholder="请选择分类">
            <el-option label="提取类" value="extraction" />
            <el-option label="分析类" value="analysis" />
          </el-select>
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="请输入模板描述" />
        </el-form-item>
        <el-form-item label="变量列表" prop="variables">
          <el-input
            v-model="variablesText"
            type="textarea"
            :rows="2"
            placeholder="每行一个变量名，如：questionText, imageUrl"
          />
        </el-form-item>
        <el-form-item label="模板内容" prop="content">
          <el-input
            v-model="form.content"
            type="textarea"
            :rows="10"
            placeholder="使用 {{variableName}} 格式引用变量"
          />
        </el-form-item>
        <el-form-item label="版本说明">
          <el-input v-model="form.versionNotes" placeholder="本次更新说明" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>

    <!-- Preview Dialog -->
    <el-dialog v-model="previewVisible" title="模板预览" width="700px">
      <div v-if="currentTemplate">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="模板名称">{{ currentTemplate.name }}</el-descriptions-item>
          <el-descriptions-item label="分类">
            <el-tag :type="currentTemplate.category === 'extraction' ? 'success' : 'primary'">
              {{ currentTemplate.category === 'extraction' ? '提取类' : '分析类' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="描述" :span="2">
            {{ currentTemplate.description }}
          </el-descriptions-item>
        </el-descriptions>

        <el-divider />

        <h4>变量赋值</h4>
        <el-form :model="previewVariables" label-width="120px">
          <el-form-item
            v-for="variable in currentTemplate.variables"
            :key="variable"
            :label="variable"
          >
            <el-input
              v-model="previewVariables[variable]"
              :placeholder="`请输入 ${variable} 的值`"
              type="textarea"
              :rows="2"
            />
          </el-form-item>
        </el-form>

        <el-button type="primary" @click="handleRenderPreview" style="width: 100%; margin-top: 16px">
          渲染预览
        </el-button>

        <el-divider />

        <h4>渲染结果</h4>
        <el-card class="preview-result">
          <pre>{{ renderedPreview }}</pre>
        </el-card>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { llmConfigApi, type PromptTemplate } from '@/api/llm-config'

interface Template {
  _id: string
  name: string
  category: 'extraction' | 'analysis'
  description: string
  variables: string[]
  content: string
  version: number
  createdAt: string
  updatedAt: string
}

const activeCategory = ref('all')
const loading = ref(false)
const templates = ref<Template[]>([])

// Dialog state
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref<FormInstance>()
const currentTemplate = ref<Template | null>(null)

// Form state
const form = reactive({
  name: '',
  category: 'extraction' as 'extraction' | 'analysis',
  description: '',
  content: '',
  variables: [] as string[],
  versionNotes: ''
})

const variablesText = computed({
  get: () => form.variables.join('\n'),
  set: (val: string) => {
    form.variables = val.split('\n').map(v => v.trim()).filter(v => v)
  }
})

const rules: FormRules = {
  name: [{ required: true, message: '请输入模板名称', trigger: 'blur' }],
  category: [{ required: true, message: '请选择分类', trigger: 'change' }],
  description: [{ required: true, message: '请输入描述', trigger: 'blur' }],
  content: [{ required: true, message: '请输入模板内容', trigger: 'blur' }],
  variables: [
    {
      validator: (rule, value, callback) => {
        if (!value || value.length === 0) {
          callback(new Error('请至少定义一个变量'))
        } else {
          callback()
        }
      },
      trigger: 'change'
    }
  ]
}

// Preview state
const previewVisible = ref(false)
const previewVariables = ref<Record<string, string>>({})
const renderedPreview = ref('')

// Fetch templates
const fetchTemplates = async () => {
  loading.value = true
  try {
    templates.value = await llmConfigApi.getTemplates(
      activeCategory.value === 'all' ? undefined : activeCategory.value,
    )
  } catch (error: any) {
    ElMessage.error(error.response?.data?.message || '获取模板列表失败')
  } finally {
    loading.value = false
  }
}

// Handle category change
const handleCategoryChange = () => {
  fetchTemplates()
}

// Open create dialog
const openCreateDialog = () => {
  isEdit.value = false
  dialogVisible.value = true
}

// Open edit dialog
const openEditDialog = (template: Template) => {
  isEdit.value = true
  currentTemplate.value = template
  Object.assign(form, {
    name: template.name,
    category: template.category,
    description: template.description,
    // Map template field (from PromptTemplate) to content (form field)
    content: (template as any).template || template.content,
    variables: [...template.variables],
    versionNotes: ''
  })
  dialogVisible.value = true
}

// Reset form
const resetForm = () => {
  formRef.value?.resetFields()
  Object.assign(form, {
    name: '',
    category: 'extraction',
    description: '',
    content: '',
    variables: [],
    versionNotes: ''
  })
  currentTemplate.value = null
}

// Handle save
const handleSave = async () => {
  if (!formRef.value) return

  await formRef.value.validate(async valid => {
    if (!valid) return

    try {
      if (isEdit.value && currentTemplate.value) {
        // Update existing template
        await llmConfigApi.updateTemplate(currentTemplate.value._id, {
          name: form.name,
          category: form.category,
          template: form.content,
          variables: form.variables,
          description: form.description,
          isActive: true,
        })
        ElMessage.success('模板更新成功')
      } else {
        // Create new template
        await llmConfigApi.createTemplate({
          templateId: form.name.toLowerCase().replace(/\s+/g, '_'),
          name: form.name,
          category: form.category,
          template: form.content,
          variables: form.variables,
          description: form.description,
          isActive: true,
        })
        ElMessage.success('模板创建成功')
      }
      dialogVisible.value = false
      fetchTemplates()
    } catch (error: any) {
      ElMessage.error(error.response?.data?.message || '保存失败')
    }
  })
}

// Handle delete
const handleDelete = async (template: Template) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除模板 "${template.name}" 吗？此操作不可恢复。`,
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    await llmConfigApi.deleteTemplate(template._id)
    ElMessage.success('删除成功')
    fetchTemplates()
  } catch (error: any) {
    if (error !== 'cancel') {
      ElMessage.error(error.response?.data?.message || '删除失败')
    }
  }
}

// Open preview dialog
const openPreviewDialog = (template: Template) => {
  currentTemplate.value = template
  previewVariables.value = {}
  template.variables.forEach(v => {
    previewVariables.value[v] = ''
  })
  renderedPreview.value = '点击"渲染预览"按钮查看结果'
  previewVisible.value = true
}

// Handle render preview
const handleRenderPreview = async () => {
  if (!currentTemplate.value) return

  try {
    const result = await llmConfigApi.previewTemplate(
      currentTemplate.value._id,
      previewVariables.value,
    )
    renderedPreview.value = result.rendered
  } catch (error: any) {
    ElMessage.error('渲染失败：' + (error.response?.data?.message || error.message))
  }
}

onMounted(() => {
  fetchTemplates()
})
</script>

<style scoped>
.prompt-template-config {
  padding: 20px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.card-header h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.el-tabs {
  margin-bottom: 20px;
}

.preview-result {
  background-color: #f5f7fa;
  border: 1px solid #dcdfe6;
}

.preview-result pre {
  white-space: pre-wrap;
  word-wrap: break-word;
  margin: 0;
  font-family: 'Courier New', monospace;
  font-size: 14px;
  line-height: 1.6;
  color: #303133;
}

.el-divider {
  margin: 20px 0;
}

.el-tag {
  margin: 2px;
}

h4 {
  margin: 0 0 12px 0;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
</style>
