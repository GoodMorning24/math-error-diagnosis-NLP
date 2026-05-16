<template>
  <div class="feature-match">
    <div class="match-bar">
      <div 
        class="match-fill"
        :style="{ 
          width: `${score * 100}%`,
          backgroundColor: getScoreColor()
        }"
      />
    </div>
    <div class="match-score">
      {{ (score * 100).toFixed(0) }}%
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

interface Props {
  score: number; // 0-1 range
}

const props = defineProps<Props>();

const getScoreColor = () => {
  if (props.score >= 0.8) return '#67c23a'; // Green for high match
  if (props.score >= 0.6) return '#e6a23c'; // Orange for medium match  
  if (props.score >= 0.4) return '#409eff'; // Blue for low-medium match
  return '#f56c6c'; // Red for low match
};
</script>

<style scoped>
.feature-match {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.match-bar {
  width: 50px;
  height: 6px;
  background: #e5e7eb;
  border-radius: 3px;
  overflow: hidden;
}

.match-fill {
  height: 100%;
  border-radius: 3px;
  transition: all 0.3s ease;
}

.match-score {
  font-size: 11px;
  font-weight: 500;
  color: #6b7280;
}
</style>