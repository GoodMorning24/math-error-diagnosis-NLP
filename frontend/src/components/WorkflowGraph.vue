<template>
  <div class="workflow-graph-container">
    <!-- SVG Canvas for Workflow Graph -->
    <svg
      ref="svgRef"
      class="workflow-svg"
      :width="svgWidth"
      :height="svgHeight"
      viewBox="0 0 800 400"
    >
      <!-- Definitions for gradients and patterns -->
      <defs>
        <linearGradient id="completedGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#4ade80;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#22c55e;stop-opacity:1" />
        </linearGradient>
        
        <linearGradient id="runningGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#60a5fa;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#3b82f6;stop-opacity:1" />
        </linearGradient>
        
        <linearGradient id="errorGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#f87171;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#ef4444;stop-opacity:1" />
        </linearGradient>

        <!-- Animated pulse for running nodes -->
        <filter id="pulse">
          <feMorphology operator="dilate" radius="2">
            <animate attributeName="radius" values="2;4;2" dur="2s" repeatCount="indefinite"/>
          </feMorphology>
          <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
          <feMerge> 
            <feMergeNode in="coloredBlur"/>
            <feMergeNode in="SourceGraphic"/> 
          </feMerge>
        </filter>
      </defs>

      <!-- Edges (connections between nodes) -->
      <g class="edges">
        <path
          v-for="edge in processedEdges"
          :key="`${edge.from}-${edge.to}`"
          :d="edge.path"
          :class="getEdgeClass(edge)"
          :stroke="getEdgeColor(edge)"
          stroke-width="2"
          fill="none"
          :marker-end="'url(#arrowhead-' + getEdgeType(edge) + ')'"
        >
          <!-- Animated flow for active edges -->
          <animate
            v-if="isEdgeActive(edge)"
            attributeName="stroke-dasharray"
            values="0 10;10 0"
            dur="1s"
            repeatCount="indefinite"
          />
        </path>

        <!-- Edge labels -->
        <text
          v-for="edge in processedEdges"
          :key="`label-${edge.from}-${edge.to}`"
          :x="edge.labelX"
          :y="edge.labelY"
          class="edge-label"
          text-anchor="middle"
          v-if="edge.label"
        >
          {{ edge.label }}
        </text>
      </g>

      <!-- Nodes -->
      <g class="nodes">
        <g
          v-for="node in processedNodes"
          :key="node.id"
          :transform="`translate(${node.x}, ${node.y})`"
          :class="getNodeClass(node)"
          @click="selectNode(node)"
        >
          <!-- Node circle -->
          <circle
            :r="nodeRadius"
            :fill="getNodeFill(node)"
            :stroke="getNodeStroke(node)"
            :stroke-width="getNodeStrokeWidth(node)"
            :filter="node.status === 'running' ? 'url(#pulse)' : ''"
            class="node-circle"
          />

          <!-- Node icon -->
          <foreignObject
            :x="-12"
            :y="-12"
            width="24"
            height="24"
            class="node-icon"
          >
            <div class="flex items-center justify-center w-6 h-6">
              <el-icon :size="16" :color="getNodeIconColor(node)">
                <component :is="getNodeIcon(node.type)" />
              </el-icon>
            </div>
          </foreignObject>

          <!-- Node label -->
          <text
            :y="nodeRadius + 20"
            text-anchor="middle"
            class="node-label"
            :class="getNodeLabelClass(node)"
          >
            {{ node.label }}
          </text>

          <!-- Progress indicator for running nodes -->
          <g v-if="node.status === 'running'">
            <!-- Background ring -->
            <circle
              :r="nodeRadius + 5"
              fill="none"
              stroke="#e5e7eb"
              stroke-width="3"
            />
            <!-- Progress ring -->
            <circle
              :r="nodeRadius + 5"
              fill="none"
              :stroke="getNodeStroke(node)"
              stroke-width="3"
              stroke-linecap="round"
              :stroke-dasharray="getProgressCircumference(nodeRadius + 5)"
              :stroke-dashoffset="getProgressOffset(nodeRadius + 5, node.progress || 0)"
              transform="rotate(-90)"
              class="progress-ring"
            >
              <animate
                attributeName="stroke-dashoffset"
                :from="getProgressCircumference(nodeRadius + 5)"
                :to="getProgressOffset(nodeRadius + 5, node.progress || 0)"
                dur="0.5s"
                fill="freeze"
              />
            </circle>
          </g>

          <!-- Duration indicator -->
          <text
            v-if="node.duration"
            :y="nodeRadius + 35"
            text-anchor="middle"
            class="duration-label"
          >
            {{ formatDuration(node.duration) }}
          </text>
        </g>
      </g>

      <!-- Arrow markers for edges -->
      <defs>
        <marker
          v-for="type in ['normal', 'active', 'completed']"
          :key="`arrowhead-${type}`"
          :id="`arrowhead-${type}`"
          markerWidth="10"
          markerHeight="7"
          refX="9"
          refY="3.5"
          orient="auto"
        >
          <polygon
            points="0 0, 10 3.5, 0 7"
            :fill="getArrowColor(type)"
          />
        </marker>
      </defs>
    </svg>

    <!-- Legend -->
    <div class="workflow-legend">
      <div class="legend-item">
        <div class="legend-icon pending"></div>
        <span>待开始</span>
      </div>
      <div class="legend-item">
        <div class="legend-icon running"></div>
        <span>进行中</span>
      </div>
      <div class="legend-item">
        <div class="legend-icon completed"></div>
        <span>已完成</span>
      </div>
      <div class="legend-item">
        <div class="legend-icon error"></div>
        <span>错误</span>
      </div>
    </div>

    <!-- Node Details Panel -->
    <el-drawer
      v-model="showNodeDetails"
      :title="selectedNode?.label || '节点详情'"
      size="400px"
      direction="rtl"
    >
      <div v-if="selectedNode" class="node-details">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="节点ID">
            {{ selectedNode.id }}
          </el-descriptions-item>
          
          <el-descriptions-item label="类型">
            <el-tag :type="getNodeTypeTagType(selectedNode.type)">
              {{ getNodeTypeText(selectedNode.type) }}
            </el-tag>
          </el-descriptions-item>
          
          <el-descriptions-item label="状态">
            <el-tag :type="getStatusTagType(selectedNode.status)">
              {{ getStatusText(selectedNode.status) }}
            </el-tag>
          </el-descriptions-item>
          
          <el-descriptions-item label="开始时间" v-if="selectedNode.startTime">
            {{ formatTime(selectedNode.startTime) }}
          </el-descriptions-item>
          
          <el-descriptions-item label="结束时间" v-if="selectedNode.endTime">
            {{ formatTime(selectedNode.endTime) }}
          </el-descriptions-item>
          
          <el-descriptions-item label="执行时长" v-if="selectedNode.duration">
            {{ formatDuration(selectedNode.duration) }}
          </el-descriptions-item>
        </el-descriptions>

        <!-- Metadata -->
        <div v-if="selectedNode.metadata" class="mt-4">
          <h4 class="font-medium mb-2">元数据</h4>
          <el-code>
            <pre>{{ JSON.stringify(selectedNode.metadata, null, 2) }}</pre>
          </el-code>
        </div>

        <!-- Related Edges -->
        <div class="mt-4">
          <h4 class="font-medium mb-2">连接关系</h4>
          <div class="space-y-2">
            <div v-for="edge in getRelatedEdges(selectedNode.id)" :key="`${edge.from}-${edge.to}`">
              <el-card size="small">
                <template v-if="edge.from === selectedNode.id">
                  {{ selectedNode.label }} → {{ getNodeById(edge.to)?.label }}
                </template>
                <template v-else>
                  {{ getNodeById(edge.from)?.label }} → {{ selectedNode.label }}
                </template>
                <el-tag size="small" class="ml-2" v-if="edge.condition">
                  {{ edge.condition }}
                </el-tag>
              </el-card>
            </div>
          </div>
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import {
  DataAnalysis, Grid, MagicStick, EditPen, Check, Warning, User
} from '@element-plus/icons-vue';
import type * as MathTypes from '../types/math-recommendation';

type WorkflowNode = MathTypes.WorkflowNode;
type WorkflowEdge = MathTypes.WorkflowEdge;

interface Props {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  currentStep?: string;
  completedSteps: string[];
  errorSteps: string[];
}

const props = withDefaults(defineProps<Props>(), {
  nodes: () => [],
  edges: () => [],
  completedSteps: () => [],
  errorSteps: () => []
});

// SVG Configuration
const svgWidth = ref(800);
const svgHeight = ref(400);
const nodeRadius = 30;

// Node positioning configuration
const nodePositions = {
  'analyze': { x: 100, y: 200 },
  'filter': { x: 250, y: 200 },
  'similar': { x: 400, y: 150 },
  'variant': { x: 400, y: 250 },
  'format': { x: 550, y: 200 },
  'quality': { x: 650, y: 200 },
  'review': { x: 550, y: 100 }
};

// State
const svgRef = ref<SVGElement>();
const selectedNode = ref<WorkflowNode | null>(null);
const showNodeDetails = ref(false);

// Computed Properties
const processedNodes = computed(() => {
  return props.nodes.map(node => {
    const position = nodePositions[node.id] || { x: 100, y: 200 };
    return {
      ...node,
      x: position.x,
      y: position.y
    };
  });
});

const processedEdges = computed(() => {
  return props.edges.map(edge => {
    const fromNode = processedNodes.value.find(n => n.id === edge.from);
    const toNode = processedNodes.value.find(n => n.id === edge.to);
    
    if (!fromNode || !toNode) return null;

    // Calculate path between nodes
    const path = calculateEdgePath(fromNode, toNode);
    
    // Calculate label position
    const labelX = (fromNode.x + toNode.x) / 2;
    const labelY = (fromNode.y + toNode.y) / 2 - 10;

    return {
      ...edge,
      path,
      labelX,
      labelY
    };
  }).filter(Boolean);
});

// Methods
const calculateEdgePath = (from: any, to: any): string => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  
  // Calculate start and end points considering node radius
  const startX = from.x + (dx / distance) * nodeRadius;
  const startY = from.y + (dy / distance) * nodeRadius;
  const endX = to.x - (dx / distance) * nodeRadius;
  const endY = to.y - (dy / distance) * nodeRadius;

  // Create curved path for better visualization
  const midX = (startX + endX) / 2;
  const midY = (startY + endY) / 2;
  const controlY = midY - 20;

  return `M ${startX} ${startY} Q ${midX} ${controlY} ${endX} ${endY}`;
};

const getNodeClass = (node: WorkflowNode): string => {
  const classes = ['workflow-node'];
  
  if (node.id === props.currentStep) {
    classes.push('current');
  }
  
  if (props.completedSteps.includes(node.id)) {
    classes.push('completed');
  }
  
  if (props.errorSteps.includes(node.id)) {
    classes.push('error');
  }

  return classes.join(' ');
};

const getNodeFill = (node: WorkflowNode): string => {
  switch (node.status) {
    case 'completed':
      return 'url(#completedGradient)';
    case 'running':
      return 'url(#runningGradient)';
    case 'error':
      return 'url(#errorGradient)';
    default:
      return '#f3f4f6';
  }
};

const getNodeStroke = (node: WorkflowNode): string => {
  switch (node.status) {
    case 'completed':
      return '#22c55e';
    case 'running':
      return '#3b82f6';
    case 'error':
      return '#ef4444';
    default:
      return '#d1d5db';
  }
};

const getNodeStrokeWidth = (node: WorkflowNode): number => {
  return node.status === 'running' ? 3 : 2;
};

const getNodeIcon = (type: string) => {
  switch (type) {
    case 'analysis':
      return DataAnalysis;
    case 'filter':
      return Grid;
    case 'generate':
      return MagicStick;
    case 'format':
      return EditPen;
    case 'quality':
      return Check;
    case 'review':
      return User;
    default:
      return Check;
  }
};

const getNodeIconColor = (node: WorkflowNode): string => {
  switch (node.status) {
    case 'completed':
      return '#ffffff';
    case 'running':
      return '#ffffff';
    case 'error':
      return '#ffffff';
    default:
      return '#6b7280';
  }
};

const getNodeLabelClass = (node: WorkflowNode): string => {
  const classes = ['text-sm'];
  
  switch (node.status) {
    case 'completed':
      classes.push('font-semibold', 'text-green-700');
      break;
    case 'running':
      classes.push('font-semibold', 'text-blue-700');
      break;
    case 'error':
      classes.push('font-semibold', 'text-red-700');
      break;
    default:
      classes.push('text-gray-500');
  }

  return classes.join(' ');
};

const getEdgeClass = (edge: any): string => {
  const classes = ['workflow-edge'];
  
  if (isEdgeActive(edge)) {
    classes.push('active');
  }
  
  return classes.join(' ');
};

const getEdgeColor = (edge: any): string => {
  if (isEdgeActive(edge)) {
    return '#3b82f6';
  }
  
  const fromCompleted = props.completedSteps.includes(edge.from);
  const toCompleted = props.completedSteps.includes(edge.to);
  
  if (fromCompleted && toCompleted) {
    return '#22c55e';
  }
  
  return '#d1d5db';
};

const getEdgeType = (edge: any): string => {
  if (isEdgeActive(edge)) return 'active';
  
  const fromCompleted = props.completedSteps.includes(edge.from);
  const toCompleted = props.completedSteps.includes(edge.to);
  
  if (fromCompleted && toCompleted) return 'completed';
  
  return 'normal';
};

const getArrowColor = (type: string): string => {
  switch (type) {
    case 'active':
      return '#3b82f6';
    case 'completed':
      return '#22c55e';
    default:
      return '#d1d5db';
  }
};

const isEdgeActive = (edge: any): boolean => {
  const fromCompleted = props.completedSteps.includes(edge.from);
  const toCurrent = edge.to === props.currentStep;
  
  return fromCompleted && toCurrent;
};

const selectNode = (node: WorkflowNode) => {
  selectedNode.value = node;
  showNodeDetails.value = true;
};

const getRelatedEdges = (nodeId: string) => {
  return props.edges.filter(edge => 
    edge.from === nodeId || edge.to === nodeId
  );
};

const getNodeById = (nodeId: string) => {
  return props.nodes.find(node => node.id === nodeId);
};

const getNodeTypeTagType = (type: string) => {
  switch (type) {
    case 'analysis':
      return 'primary';
    case 'filter':
      return 'warning';
    case 'generate':
      return 'success';
    case 'format':
      return 'info';
    case 'quality':
      return 'primary';
    case 'review':
      return 'danger';
    default:
      return '';
  }
};

const getNodeTypeText = (type: string) => {
  switch (type) {
    case 'analysis':
      return '分析';
    case 'filter':
      return '筛选';
    case 'generate':
      return '生成';
    case 'format':
      return '格式化';
    case 'quality':
      return '质量评估';
    case 'review':
      return '人工审核';
    default:
      return type;
  }
};

const getStatusTagType = (status: string) => {
  switch (status) {
    case 'running':
      return 'warning';
    case 'completed':
      return 'success';
    case 'error':
      return 'danger';
    default:
      return '';
  }
};

const getStatusText = (status: string) => {
  switch (status) {
    case 'pending':
      return '待开始';
    case 'running':
      return '进行中';
    case 'completed':
      return '已完成';
    case 'error':
      return '错误';
    case 'skipped':
      return '已跳过';
    default:
      return status;
  }
};

const formatTime = (timestamp: string) => {
  return new Date(timestamp).toLocaleString();
};

const formatDuration = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}秒`;

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}分${remainingSeconds}秒`;
};

// Progress ring calculation helpers
const getProgressCircumference = (radius: number) => {
  return 2 * Math.PI * radius;
};

const getProgressOffset = (radius: number, progress: number) => {
  const circumference = 2 * Math.PI * radius;
  const clampedProgress = Math.max(0, Math.min(100, progress));
  return circumference - (clampedProgress / 100) * circumference;
};

// Lifecycle
onMounted(() => {
  // Adjust SVG size based on container
  const updateSize = () => {
    if (svgRef.value) {
      const container = svgRef.value.parentElement;
      if (container) {
        svgWidth.value = container.clientWidth;
        svgHeight.value = Math.max(400, container.clientHeight);
      }
    }
  };

  updateSize();
  window.addEventListener('resize', updateSize);
});
</script>

<style scoped>
.workflow-graph-container {
  width: 100%;
  height: 400px;
  position: relative;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fafafa;
}

.workflow-svg {
  width: 100%;
  height: 100%;
  background: linear-gradient(45deg, #f9fafb 25%, transparent 25%),
              linear-gradient(-45deg, #f9fafb 25%, transparent 25%),
              linear-gradient(45deg, transparent 75%, #f9fafb 75%),
              linear-gradient(-45deg, transparent 75%, #f9fafb 75%);
  background-size: 20px 20px;
  background-position: 0 0, 0 10px, 10px -10px, -10px 0px;
}

.workflow-node {
  cursor: pointer;
  transition: all 0.3s ease;
}

.workflow-node:hover .node-circle {
  transform: scale(1.1);
}

.workflow-node.current .node-circle {
  filter: drop-shadow(0 0 10px rgba(59, 130, 246, 0.5));
}

.workflow-edge {
  transition: all 0.3s ease;
}

.workflow-edge.active {
  stroke-dasharray: 5, 5;
}

.node-label {
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 12px;
  font-weight: 500;
}

.edge-label {
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 10px;
  fill: #6b7280;
}

.duration-label {
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 10px;
  fill: #9ca3af;
}

.progress-ring {
  opacity: 0.7;
}

.workflow-legend {
  position: absolute;
  top: 16px;
  right: 16px;
  background: rgba(255, 255, 255, 0.9);
  padding: 12px;
  border-radius: 8px;
  border: 1px solid #e5e7eb;
  display: flex;
  flex-direction: column;
  gap: 8px;
  backdrop-filter: blur(4px);
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #6b7280;
}

.legend-icon {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1px solid #d1d5db;
}

.legend-icon.pending {
  background: #f3f4f6;
  border-color: #d1d5db;
}

.legend-icon.running {
  background: linear-gradient(45deg, #60a5fa, #3b82f6);
  border-color: #3b82f6;
}

.legend-icon.completed {
  background: linear-gradient(45deg, #4ade80, #22c55e);
  border-color: #22c55e;
}

.legend-icon.error {
  background: linear-gradient(45deg, #f87171, #ef4444);
  border-color: #ef4444;
}

.node-details {
  padding: 16px;
}

.el-code {
  background: #f3f4f6;
  border-radius: 4px;
  padding: 8px;
  font-size: 12px;
}

.el-code pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>