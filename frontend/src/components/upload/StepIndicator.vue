<template>
  <div class="flex items-center justify-center mb-8">
    <div v-for="(step, index) in steps" :key="step.number" class="flex items-center">
      <!-- Step Circle -->
      <div
        class="flex flex-col items-center cursor-pointer transition-all duration-200"
        :class="{ 'cursor-default': !isClickable(step.number) }"
        @click="handleStepClick(step.number)"
      >
        <div
          class="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-200"
          :class="getStepClass(step.number)"
        >
          <template v-if="isCompleted(step.number)">
            <el-icon><Check /></el-icon>
          </template>
          <template v-else>
            {{ step.number }}
          </template>
        </div>
        <span
          class="mt-2 text-xs font-medium transition-colors duration-200"
          :class="getLabelClass(step.number)"
        >
          {{ step.label }}
        </span>
      </div>

      <!-- Connector Line (not after last step) -->
      <div
        v-if="index < steps.length - 1"
        class="w-16 h-0.5 mx-2 transition-colors duration-200"
        :class="getConnectorClass(step.number)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { Check } from '@element-plus/icons-vue';

interface Props {
  currentStep: number;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  change: [step: number];
}>();

const steps = [
  { number: 1, label: '选择学生' },
  { number: 2, label: '选择考试' },
  { number: 3, label: '上传识别' }
] as const;

/**
 * Check if step is completed
 */
function isCompleted(stepNumber: number): boolean {
  return stepNumber < props.currentStep;
}

/**
 * Check if step is current
 */
function isCurrent(stepNumber: number): boolean {
  return stepNumber === props.currentStep;
}

/**
 * Check if step is clickable (completed steps can be clicked)
 */
function isClickable(stepNumber: number): boolean {
  return isCompleted(stepNumber);
}

/**
 * Get CSS classes for step circle
 */
function getStepClass(stepNumber: number): string {
  if (isCurrent(stepNumber)) {
    return 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-600 ring-offset-2';
  }

  if (isCompleted(stepNumber)) {
    return 'bg-green-500 text-white hover:bg-green-600';
  }

  // Future step
  return 'bg-gray-200 text-gray-400';
}

/**
 * Get CSS classes for step label
 */
function getLabelClass(stepNumber: number): string {
  if (isCurrent(stepNumber)) {
    return 'text-indigo-600 font-bold';
  }

  if (isCompleted(stepNumber)) {
    return 'text-green-600';
  }

  // Future step
  return 'text-gray-400';
}

/**
 * Get CSS classes for connector line
 */
function getConnectorClass(stepNumber: number): string {
  // Connector after completed step should be indigo
  if (stepNumber < props.currentStep) {
    return 'bg-indigo-600';
  }

  // Connector after current or future step should be gray
  return 'bg-gray-200';
}

/**
 * Handle step click - emit change event for completed steps
 */
function handleStepClick(stepNumber: number): void {
  if (isCompleted(stepNumber)) {
    emit('change', stepNumber);
  }
}
</script>
