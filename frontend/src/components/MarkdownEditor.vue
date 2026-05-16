<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import MarkdownIt from 'markdown-it'

const md = new MarkdownIt()

interface Props {
  modelValue?: string
  questionMarkdowns?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  questionMarkdowns: () => []
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:questionMarkdowns': [value: string[]]
  'save': []
}>()

const localContent = ref(props.modelValue)
const localQuestions = ref([...props.questionMarkdowns])

// Sync with props
watch(() => props.modelValue, (newValue) => {
  localContent.value = newValue
})

watch(() => props.questionMarkdowns, (newValue) => {
  localQuestions.value = [...newValue]
})

// Emit updates
watch(localContent, (newValue) => {
  emit('update:modelValue', newValue)
})

watch(localQuestions, (newValue) => {
  emit('update:questionMarkdowns', newValue)
})

const renderedContent = computed(() => {
  return md.render(localContent.value)
})

const handleSave = () => {
  emit('save')
}
</script>

<template>
  <div class="flex flex-col h-full">
    <!-- Main Content Editor -->
    <div class="flex-1 flex border border-gray-300 rounded-t-lg overflow-hidden">
      <!-- Editor Panel -->
      <div class="w-1/2 flex flex-col border-r border-gray-300">
        <div class="bg-gray-100 px-4 py-2 font-medium text-gray-700 border-b border-gray-300">
          编辑器
        </div>
        <textarea
          v-model="localContent"
          class="flex-1 p-4 font-mono text-sm resize-none focus:outline-none"
          placeholder="在此输入 Markdown 内容..."
        ></textarea>
      </div>

      <!-- Preview Panel -->
      <div class="w-1/2 flex flex-col">
        <div class="bg-gray-100 px-4 py-2 font-medium text-gray-700 border-b border-gray-300">
          预览
        </div>
        <div
          class="flex-1 p-4 overflow-auto prose prose-sm max-w-none"
          v-html="renderedContent"
        ></div>
      </div>
    </div>

    <!-- Question Markdowns Section -->
    <div v-if="questionMarkdowns && questionMarkdowns.length > 0" class="border border-t-0 border-gray-300 rounded-b-lg bg-gray-50">
      <div class="px-4 py-2 font-medium text-gray-700 border-b border-gray-300">
        题目 Markdown ({{ questionMarkdowns.length }})
      </div>
      <div class="p-4 space-y-2 max-h-40 overflow-auto">
        <div
          v-for="(question, index) in localQuestions"
          :key="index"
          class="text-sm text-gray-600 p-2 bg-white rounded border border-gray-200"
        >
          <span class="font-medium text-gray-800">Q{{ index + 1 }}:</span>
          <span class="ml-2">{{ question }}</span>
        </div>
      </div>
    </div>

    <!-- Action Buttons -->
    <div class="mt-4 flex justify-end space-x-3">
      <button
        @click="handleSave"
        class="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors duration-200 font-medium"
      >
        保存
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Markdown content styling */
.prose {
  line-height: 1.6;
}

.prose :deep(h1) {
  font-size: 2em;
  font-weight: bold;
  margin-top: 0.5em;
  margin-bottom: 0.5em;
  border-bottom: 1px solid #e5e7eb;
  padding-bottom: 0.3em;
}

.prose :deep(h2) {
  font-size: 1.5em;
  font-weight: bold;
  margin-top: 0.8em;
  margin-bottom: 0.4em;
  border-bottom: 1px solid #e5e7eb;
  padding-bottom: 0.2em;
}

.prose :deep(h3) {
  font-size: 1.25em;
  font-weight: bold;
  margin-top: 0.6em;
  margin-bottom: 0.3em;
}

.prose :deep(p) {
  margin-top: 0.5em;
  margin-bottom: 0.5em;
}

.prose :deep(ul),
.prose :deep(ol) {
  padding-left: 1.5em;
  margin-top: 0.5em;
  margin-bottom: 0.5em;
}

.prose :deep(li) {
  margin-top: 0.25em;
  margin-bottom: 0.25em;
}

.prose :deep(code) {
  background-color: #f3f4f6;
  padding: 0.2em 0.4em;
  border-radius: 0.25em;
  font-family: 'Courier New', Courier, monospace;
  font-size: 0.9em;
}

.prose :deep(pre) {
  background-color: #1f2937;
  color: #f9fafb;
  padding: 1em;
  border-radius: 0.5em;
  overflow-x: auto;
  margin-top: 0.5em;
  margin-bottom: 0.5em;
}

.prose :deep(pre code) {
  background-color: transparent;
  padding: 0;
  color: inherit;
}

.prose :deep(blockquote) {
  border-left: 4px solid #3b82f6;
  padding-left: 1em;
  margin-top: 0.5em;
  margin-bottom: 0.5em;
  color: #6b7280;
  font-style: italic;
}

.prose :deep(a) {
  color: #2563eb;
  text-decoration: underline;
}

.prose :deep(a:hover) {
  color: #1d4ed8;
}

.prose :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin-top: 0.5em;
  margin-bottom: 0.5em;
}

.prose :deep(th),
.prose :deep(td) {
  border: 1px solid #e5e7eb;
  padding: 0.5em;
  text-align: left;
}

.prose :deep(th) {
  background-color: #f3f4f6;
  font-weight: bold;
}

.prose :deep(img) {
  max-width: 100%;
  height: auto;
  border-radius: 0.25em;
}

.prose :deep(hr) {
  border-top: 1px solid #e5e7eb;
  margin-top: 1em;
  margin-bottom: 1em;
}
</style>
