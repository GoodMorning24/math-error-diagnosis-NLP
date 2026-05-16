<template>
  <div ref="container" class="markdown-renderer-content" :class="{ 'inline': inline }" v-html="renderedContent"></div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch, computed, nextTick } from 'vue';
import { marked } from 'marked';
import renderMathInElement from 'katex/dist/contrib/auto-render.mjs';
import 'katex/dist/katex.min.css';

const props = defineProps({
  content: String,
  inline: Boolean,
});

const container = ref<HTMLElement | null>(null);

const renderedContent = computed(() => {
  if (!props.content) return '';

  let content = props.content;
  
  // Pre-process: protect math blocks from being mangled by marked.js
  const mathBlocks: string[] = [];
  
  // 1. Protect $$ ... $$ (display math)
  content = content.replace(/\$\$([\s\S]+?)\$\$/g, (match) => {
    const placeholder = `@@MATH${mathBlocks.length}@@`;
    mathBlocks.push(match);
    return placeholder;
  });

  // 2. Protect \begin{...} ... \end{...}
  content = content.replace(/\\begin\{([a-z*]+)\}[\s\S]+?\\end\{\1\}/gi, (match) => {
    const placeholder = `@@MATH${mathBlocks.length}@@`;
    mathBlocks.push(match);
    return placeholder;
  });

  // 3. Protect \( ... \) and \[ ... \]
  content = content.replace(/\\\( [\s\S]+? \\\)/g, (match) => {
    const placeholder = `@@MATH${mathBlocks.length}@@`;
    mathBlocks.push(match);
    return placeholder;
  });
  content = content.replace(/\\\[ [\s\S]+? \\\]/g, (match) => {
    const placeholder = `@@MATH${mathBlocks.length}@@`;
    mathBlocks.push(match);
    return placeholder;
  });
  // Also match without spaces
  content = content.replace(/\\\([\s\S]+?\\\)/g, (match) => {
    const placeholder = `@@MATH${mathBlocks.length}@@`;
    mathBlocks.push(match);
    return placeholder;
  });
  content = content.replace(/\\\[[\s\S]+?\\\]/g, (match) => {
    const placeholder = `@@MATH${mathBlocks.length}@@`;
    mathBlocks.push(match);
    return placeholder;
  });

  // 4. Protect $ ... $ (inline math)
  // More careful regex to avoid matching regular dollar signs
  content = content.replace(/\$([^\$\s](?:[^\$]*?[^\$\s])?)\$/g, (match) => {
    const placeholder = `@@MATH${mathBlocks.length}@@`;
    mathBlocks.push(match);
    return placeholder;
  });

  // Now run marked with breaks: true to handle single newlines
  let html = marked.parse(content, { 
    breaks: true,
    gfm: true 
  }) as string;

  // Restore math blocks
  mathBlocks.forEach((block, i) => {
    const placeholder = `@@MATH${i}@@`;
    html = html.replace(placeholder, () => block);
  });

  return html;
});

const renderMath = () => {
  if (container.value) {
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

watch(renderedContent, () => {
  renderMath();
});
</script>

<style scoped>
.markdown-renderer-content {
  word-break: break-word;
  line-height: 1.6;
  color: inherit;
}
.markdown-renderer-content :deep(p) {
  margin-bottom: 1em;
}
.markdown-renderer-content :deep(p:last-child) {
  margin-bottom: 0;
}
.markdown-renderer-content :deep(ul), .markdown-renderer-content :deep(ol) {
  padding-left: 1.5em;
  margin-bottom: 1em;
}
.markdown-renderer-content :deep(li) {
  margin-bottom: 0.5em;
}
.markdown-renderer-content :deep(h1), 
.markdown-renderer-content :deep(h2), 
.markdown-renderer-content :deep(h3), 
.markdown-renderer-content :deep(h4) {
  font-weight: bold;
  margin-top: 1em;
  margin-bottom: 0.5em;
}
.markdown-renderer-content :deep(pre) {
  background-color: #f3f4f6;
  padding: 0.5em;
  border-radius: 4px;
  overflow-x: auto;
}
.markdown-renderer-content :deep(code) {
  background-color: #f3f4f6;
  padding: 0.1em 0.3em;
  border-radius: 2px;
  font-family: monospace;
}
.inline {
  display: inline;
}
</style>
