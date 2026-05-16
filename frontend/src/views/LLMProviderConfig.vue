<template>
  <div class="p-6 max-w-7xl mx-auto">
    <div class="flex justify-between items-center mb-6">
      <h1 class="text-2xl font-bold text-gray-900">LLM 提供商配置</h1>
      <el-button type="primary" @click="showCreateDialog = true">
        添加提供商
      </el-button>
    </div>

    <el-table :data="providers" stripe>
      <el-table-column prop="name" label="名称" width="200" />
      <el-table-column prop="provider" label="类型" width="120">
        <template #default="{ row }">
          <el-tag :type="getProviderTagType(row.provider)">
            {{ row.provider }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="model" label="模型" width="180" />
      <el-table-column label="视觉能力" width="100" align="center">
        <template #default="{ row }">
          <el-icon v-if="row.isVisionCapable" color="#67c23a">
            <Check />
          </el-icon>
          <el-icon v-else color="#909399">
            <Close />
          </el-icon>
        </template>
      </el-table-column>
      <el-table-column prop="isActive" label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.isActive ? 'success' : 'info'">
            {{ row.isActive ? '启用' : '禁用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="180" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="editProvider(row)">
            编辑
          </el-button>
          <el-button link type="danger" @click="confirmDelete(row)">
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- Create/Edit Dialog -->
    <el-dialog
      v-model="showCreateDialog"
      :title="editingProvider ? '编辑提供商' : '添加提供商'"
      width="600px"
    >
      <el-form :model="formData" label-width="120px">
        <el-form-item label="名称">
          <el-input v-model="formData.name" placeholder="如: DeepSeek V3 (Main)" />
        </el-form-item>
        <el-form-item label="提供商类型">
          <el-select v-model="formData.provider">
            <el-option label="DeepSeek" value="deepseek" />
            <el-option label="OpenAI" value="openai" />
            <el-option label="Doubao" value="doubao" />
            <el-option label="Qwen" value="qwen" />
            <el-option label="Gemini" value="gemini" />
            <el-option label="BigModel" value="bigmodel" />
          </el-select>
        </el-form-item>
        <el-form-item label="模型代码">
          <el-input v-model="formData.model" placeholder="如: deepseek-chat" />
        </el-form-item>
        <el-form-item label="API密钥">
          <el-input
            v-model="formData.apiKey"
            type="password"
            show-password
            placeholder="API密钥"
          />
        </el-form-item>
        <el-form-item label="Base URL">
          <el-input v-model="formData.baseUrl" placeholder="API端点（可选）" />
        </el-form-item>
        <el-form-item label="视觉能力">
          <el-switch v-model="formData.isVisionCapable" />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-switch v-model="formData.isActive" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreateDialog = false">取消</el-button>
        <el-button type="primary" @click="saveProvider">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Check, Close } from '@element-plus/icons-vue';
import { llmConfigApi, type LLMProviderConfig } from '@/api/llm-config';

const providers = ref<LLMProviderConfig[]>([]);
const showCreateDialog = ref(false);
const editingProvider = ref<LLMProviderConfig | null>(null);
const formData = ref({
  name: '',
  provider: 'deepseek',
  model: '',
  apiKey: '',
  baseUrl: '',
  isVisionCapable: false,
  isActive: true,
  parameters: {},
  costPer1kInput: 0,
  costPer1kOutput: 0,
});

const loadProviders = async () => {
  try {
    providers.value = await llmConfigApi.getProviders();
  } catch (error) {
    ElMessage.error('加载提供商列表失败');
  }
};

const editProvider = (provider: LLMProviderConfig) => {
  editingProvider.value = provider;
  formData.value = {
    name: provider.name,
    provider: provider.provider,
    model: provider.model,
    apiKey: provider.apiKey || '',
    baseUrl: provider.baseUrl || '',
    isVisionCapable: provider.isVisionCapable,
    isActive: provider.isActive,
    parameters: provider.parameters || {},
    costPer1kInput: provider.costPer1kInput,
    costPer1kOutput: provider.costPer1kOutput,
  };
  showCreateDialog.value = true;
};

const saveProvider = async () => {
  try {
    if (editingProvider.value) {
      await llmConfigApi.updateProvider(editingProvider.value._id, formData.value);
      ElMessage.success('更新成功');
    } else {
      await llmConfigApi.createProvider(formData.value as any);
      ElMessage.success('创建成功');
    }
    showCreateDialog.value = false;
    editingProvider.value = null;
    resetForm();
    await loadProviders();
  } catch (error) {
    ElMessage.error('保存失败');
  }
};

const confirmDelete = (provider: LLMProviderConfig) => {
  ElMessageBox.confirm(`确定要删除 ${provider.name} 吗？`, '确认删除', {
    type: 'warning',
  }).then(async () => {
    try {
      await llmConfigApi.deleteProvider(provider._id);
      ElMessage.success('删除成功');
      await loadProviders();
    } catch (error) {
      ElMessage.error('删除失败');
    }
  });
};

const resetForm = () => {
  formData.value = {
    name: '',
    provider: 'deepseek',
    model: '',
    apiKey: '',
    baseUrl: '',
    isVisionCapable: false,
    isActive: true,
    parameters: {},
    costPer1kInput: 0,
    costPer1kOutput: 0,
  };
};

const getProviderTagType = (provider: string) => {
  const types: Record<string, any> = {
    deepseek: 'primary',
    openai: 'success',
    doubao: 'warning',
    qwen: 'info',
    gemini: 'danger',
    bigmodel: '',
  };
  return types[provider] || '';
};

onMounted(() => {
  loadProviders();
});
</script>
