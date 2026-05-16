<template>
  <el-card shadow="never" class="mb-6 border-gray-200">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-6">
      <div class="flex-1">
        <h3 class="text-base font-bold mb-4 flex items-center text-gray-800">
          <el-icon class="mr-2 text-indigo-600"><Monitor /></el-icon> 判题配置
        </h3>
        <el-checkbox-group v-model="modelIds" class="flex flex-wrap gap-3">
          <el-checkbox 
            v-for="model in availableModels" 
            :key="model.id" 
            :label="model.id"
            border
            class="!ml-0 !mr-0"
          >
            <div class="flex items-center">
              <span class="text-sm font-medium">{{ model.name }}</span>
              <el-tag size="small" type="info" class="ml-2" effect="plain">{{ model.provider }}</el-tag>
            </div>
          </el-checkbox>
        </el-checkbox-group>
      </div>
      
      <div class="flex flex-col items-end gap-3">
        <div class="flex items-center text-sm text-gray-500">
          <span class="mr-2">稳定性测试次数:</span>
          <el-input-number v-model="internalIterations" :min="1" :max="5" size="small" />
        </div>
        <div class="space-x-2 flex">
          <slot name="actions"></slot>
        </div>
      </div>
    </div>
    
    <!-- Progress Bar -->
    <div v-if="loading" class="mt-6 border-t pt-4">
      <div class="flex justify-between items-center mb-2">
        <span class="text-sm font-medium text-gray-700">判题进度: {{ progress.completed }} / {{ progress.total }}</span>
        <span class="text-xs text-red-400" v-if="progress.failed > 0">{{ progress.failed }} 个任务失败</span>
      </div>
      <el-progress 
        :percentage="Math.round((progress.completed / progress.total) * 100) || 0" 
        :status="progress.failed > 0 ? 'warning' : undefined"
        :stroke-width="8"
        striped
        striped-flow
      />
    </div>
  </el-card>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Monitor } from '@element-plus/icons-vue';

const props = defineProps<{
  modelValue: string[];
  iterations: number;
  availableModels: any[];
  loading: boolean;
  progress: { completed: number; total: number; failed: number };
}>();

const emit = defineEmits(['update:modelValue', 'update:iterations']);

const modelIds = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
});

const internalIterations = computed({
  get: () => props.iterations,
  set: (val) => emit('update:iterations', val)
});
</script>
