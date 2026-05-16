<template>
  <div ref="container" class="math-renderer-content" :class="{ 'inline': inline }">
    {{ formula }}
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch, nextTick } from 'vue';
import renderMathInElement from 'katex/dist/contrib/auto-render.mjs';
import 'katex/dist/katex.min.css';

const props = defineProps<{
  formula: string;
  inline?: boolean;
}>();

const container = ref<HTMLElement | null>(null);

// Convert escaped newlines to actual newlines
const processFormula = (formula: string): string => {
  return formula.replace(/\\n/g, '\n');
};

const renderMath = () => {
  if (container.value) {
    const processed = processFormula(props.formula);
    container.value.textContent = processed;
    nextTick(() => {
      renderMathInElement(container.value!, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false },
          { left: '\\[', right: '\\]', display: true },
        ],
        throwOnError: false,
      });
    });
  }
};

onMounted(renderMath);
watch(() => props.formula, renderMath);
</script>

<style scoped>
.math-renderer-content {
  word-break: break-word;
  white-space: pre-wrap; /* Preserve newlines */
  line-height: 1.6;      /* Better readability */
  font-size: 0.95rem;
  color: #374151;        /* gray-700 */
}
/* Ensure KaTeX display equations scroll if too wide */
:deep(.katex-display) {
  overflow-x: auto;
  overflow-y: hidden;
  padding: 0.5em 0;
}
.inline {
  display: inline;
}
</style>
