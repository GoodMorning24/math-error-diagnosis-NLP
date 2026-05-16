<template>
  <el-config-provider>
    <div class="common-layout h-screen flex overflow-hidden bg-gray-50">
      <!-- Sidebar -->
      <aside 
        class="bg-indigo-900 text-white flex-shrink-0 hidden md:flex flex-col transition-all duration-300 ease-in-out relative"
        :class="isCollapsed ? 'w-20' : 'w-64'"
      >
        <!-- Logo Area -->
        <div class="p-6 flex items-center gap-3 overflow-hidden whitespace-nowrap">
          <div class="w-8 h-8 bg-white rounded-lg flex-shrink-0 flex items-center justify-center">
            <span class="text-indigo-900 font-bold text-xl">A</span>
          </div>
          <h1 
            class="text-xl font-bold tracking-tight transition-opacity duration-200"
            :class="isCollapsed ? 'opacity-0' : 'opacity-100'"
          >
            AI 试卷批阅
          </h1>
        </div>
        
        <!-- Toggle Button (Inside Sidebar) -->
        <div 
          class="absolute -right-3 top-7 w-6 h-6 bg-indigo-800 rounded-full border border-indigo-700 flex items-center justify-center cursor-pointer hover:bg-indigo-700 z-50 shadow-md"
          @click="isCollapsed = !isCollapsed"
        >
          <el-icon size="12">
            <component :is="isCollapsed ? Expand : Fold" />
          </el-icon>
        </div>
        
        <!-- Navigation -->
        <nav class="flex-1 px-3 space-y-1 mt-4 overflow-y-auto">
          <template v-for="group in menuGroups" :key="group.name">
            <!-- Group Title -->
            <div
              v-show="!isCollapsed"
              class="px-4 py-2 text-xs font-semibold text-indigo-300 uppercase tracking-wider mt-4 first:mt-0"
            >
              {{ group.name }}
            </div>
            <div
              v-show="isCollapsed"
              class="px-0 py-2 mt-4 first:mt-0 flex justify-center"
            >
              <div class="w-8 h-px bg-indigo-700"></div>
            </div>

            <!-- Group Items -->
            <div class="space-y-1">
              <template v-for="item in group.children" :key="item.path">
                <!-- Single Level Item -->
                <router-link
                  v-if="!item.children"
                  :to="item.path"
                  class="flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all text-sm"
                  :class="[
                    isActiveRoute(item.path)
                      ? 'bg-indigo-800 text-white shadow-sm'
                      : 'text-indigo-100 hover:bg-indigo-800/50',
                    isCollapsed ? 'justify-center px-0' : ''
                  ]"
                  :title="isCollapsed ? item.title : ''"
                >
                  <el-icon :size="18" class="flex-shrink-0"><component :is="item.icon" /></el-icon>
                  <span
                    v-show="!isCollapsed"
                    class="whitespace-nowrap overflow-hidden transition-all duration-300"
                  >
                    {{ item.title }}
                  </span>
                </router-link>

                <!-- Submenu -->
                <div v-else class="space-y-1">
                  <!-- Parent Menu Item -->
                  <div
                    @click="!isCollapsed && toggleSubmenu(item.path)"
                    class="flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all text-sm cursor-pointer"
                    :class="[
                      isActiveGroup(item)
                        ? 'bg-indigo-800/60 text-white'
                        : 'text-indigo-100 hover:bg-indigo-800/50',
                      isCollapsed ? 'justify-center px-0' : ''
                    ]"
                    :title="isCollapsed ? item.title : ''"
                  >
                    <el-icon :size="18" class="flex-shrink-0"><component :is="item.icon" /></el-icon>
                    <span
                      v-show="!isCollapsed"
                      class="whitespace-nowrap overflow-hidden transition-all duration-300 flex-1"
                    >
                      {{ item.title }}
                    </span>
                    <el-icon v-show="!isCollapsed" :size="14" class="transition-transform" :class="expandedMenus.includes(item.path) ? 'rotate-180' : ''">
                      <ArrowDown />
                    </el-icon>
                  </div>

                  <!-- Submenu Items -->
                  <div
                    v-show="!isCollapsed && expandedMenus.includes(item.path)"
                    class="ml-4 pl-4 border-l border-indigo-700/50 space-y-1"
                  >
                    <router-link
                      v-for="subItem in item.children"
                      :key="subItem.path"
                      :to="subItem.path"
                      class="flex items-center gap-2 px-3 py-2 rounded-lg transition-all text-xs"
                      :class="[
                        isActiveRoute(subItem.path)
                          ? 'bg-indigo-800 text-white'
                          : 'text-indigo-200 hover:bg-indigo-800/40 hover:text-white'
                      ]"
                    >
                      <el-icon :size="14"><component :is="subItem.icon" /></el-icon>
                      <span class="whitespace-nowrap overflow-hidden">{{ subItem.title }}</span>
                    </router-link>
                  </div>
                </div>
              </template>
            </div>
          </template>
        </nav>

        <!-- User Profile Area -->
        <div class="p-4 border-t border-indigo-800 overflow-hidden whitespace-nowrap">
          <div class="flex items-center gap-3 px-2 py-2">
            <el-avatar :size="32" class="flex-shrink-0" src="https://github.com/identicons/jasonlong.png" />
            <div v-show="!isCollapsed" class="text-sm">
              <p class="font-medium truncate max-w-[120px]">管理员</p>
              <p class="text-indigo-300 text-[10px]">MVP 验证版</p>
            </div>
          </div>
        </div>
      </aside>

      <!-- Main Content -->
      <div class="flex-1 flex flex-col overflow-hidden min-w-0">
        <header class="h-16 bg-white border-b flex items-center justify-between px-8 flex-shrink-0">
          <div class="flex items-center space-x-4">
            <h2 class="text-lg font-semibold text-gray-800">
              {{ $route.meta.title || '系统首页' }}
            </h2>
          </div>
          <div class="flex items-center space-x-4">
            <el-button circle><el-icon><Bell /></el-icon></el-button>
            <el-button circle><el-icon><Setting /></el-icon></el-button>
          </div>
        </header>

        <main class="flex-1 overflow-y-auto p-8">
          <div class="max-w-7xl mx-auto">
            <router-view />
          </div>
        </main>
      </div>
    </div>
  </el-config-provider>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRoute } from 'vue-router';
import { ElConfigProvider } from 'element-plus';
import {
  DataLine, Document, Bell, Setting,
  EditPen, User, Upload, Reading,
  Fold, Expand, Grid as GridIcon, Aim, Collection, Tools, MagicStick,
  ArrowDown, Monitor, Histogram, CollectionTag, Notebook, ChatDotRound
} from '@element-plus/icons-vue';

const route = useRoute();
const isCollapsed = ref(false);
const expandedMenus = ref<string[]>([]);

// 按业务流程组织的2层菜单结构
const menuGroups = [
  {
    name: '数据概览',
    children: [
      { path: '/', title: '仪表盘', icon: DataLine },
    ]
  },
  {
    name: '试卷管理',
    children: [
      { path: '/exams', title: '试卷管理', icon: Document },
      { path: '/upload-answers', title: '答卷识别', icon: Upload },
      { path: '/exam-review', title: '试卷点评', icon: ChatDotRound },
    ]
  },
  {
    name: '智能判题',
    children: [
      { path: '/grading', title: '智能判题', icon: EditPen },
    ]
  },
  {
    name: '学生学情',
    children: [
      { path: '/students', title: '学生管理', icon: User },
      {
        path: '/student-analysis',
        title: '学情分析',
        icon: Histogram,
        children: [
          { path: '/students', title: '学生管理', icon: User },
          { path: '/grading', title: '成绩分析', icon: Monitor },
        ]
      },
    ]
  },
  {
    name: '智能推荐',
    children: [
      { path: '/math-recommendation', title: '题目推荐', icon: MagicStick },
      { path: '/math-recommendation/history', title: '推荐历史', icon: Collection },
    ]
  },
  {
    name: '知识管理',
    children: [
      { path: '/knowledge-atlas', title: '知识图谱', icon: Reading },
      { path: '/patterns', title: '题型与策略', icon: Aim },
      { path: '/question-bank', title: '原子题库', icon: GridIcon },
    ]
  },
  {
    name: '系统配置',
    children: [
      { path: '/llm-config/providers', title: 'LLM提供商', icon: Tools },
      { path: '/llm-config/prompts', title: '提示词模板', icon: Notebook },
    ]
  },
];

// 判断路由是否激活
const isActiveRoute = (path: string) => {
  if (path === '/') {
    return route.path === '/';
  }
  return route.path === path || route.path.startsWith(path + '/');
};

// 判断分组是否有激活的路由
const isActiveGroup = (group: any) => {
  // 检查该组是否有任何子项或子子项处于激活状态
  return group.children?.some((item: any) => {
    if (item.children) {
      return item.children.some((sub: any) => isActiveRoute(sub.path));
    }
    return isActiveRoute(item.path);
  });
};

// 切换子菜单展开/收起
const toggleSubmenu = (path: string) => {
  const index = expandedMenus.value.indexOf(path);
  if (index > -1) {
    expandedMenus.value.splice(index, 1);
  } else {
    expandedMenus.value.push(path);
  }
};

// 自动展开当前激活的子菜单
const initExpandedMenus = () => {
  menuGroups.forEach(group => {
    group.children.forEach((item: any) => {
      if (item.children && isActiveGroup(item)) {
        if (!expandedMenus.value.includes(item.path)) {
          expandedMenus.value.push(item.path);
        }
      }
    });
  });
};

initExpandedMenus();
</script>

<style>
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}

/* Custom Scrollbar for navigation */
nav::-webkit-scrollbar {
  width: 4px;
}
nav::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 2px;
}

/* Smooth expand/collapse for submenu */
.submenu-enter-active,
.submenu-leave-active {
  transition: all 0.3s ease;
}
.submenu-enter-from,
.submenu-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
