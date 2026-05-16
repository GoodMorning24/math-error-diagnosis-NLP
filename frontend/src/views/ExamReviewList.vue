<template>
  <div class="p-8 max-w-7xl mx-auto">
    <!-- Header -->
    <div class="flex justify-between items-center mb-8">
      <div>
        <h1 class="text-3xl font-bold text-gray-900">试卷点评</h1>
        <p class="text-gray-500 mt-2">管理试卷点评与分析记录</p>
      </div>
      <el-button type="primary" size="large" @click="createNew">
        <el-icon class="mr-2"><Plus /></el-icon> 新建考试
      </el-button>
    </div>

    <!-- Filters -->
    <el-card shadow="never" class="mb-4">
      <el-form :inline="true">
        <el-form-item label="科目">
          <el-select v-model="filters.subject" placeholder="全部" clearable class="!w-32" @change="fetchList">
            <el-option label="语文" value="语文" />
            <el-option label="数学" value="数学" />
            <el-option label="英语" value="英语" />
            <el-option label="物理" value="物理" />
            <el-option label="化学" value="化学" />
            <el-option label="生物" value="生物" />
            <el-option label="历史" value="历史" />
            <el-option label="地理" value="地理" />
            <el-option label="政治" value="政治" />
          </el-select>
        </el-form-item>
        <el-form-item label="年级">
          <el-select v-model="filters.grade" placeholder="全部" clearable class="!w-32" @change="fetchList">
            <el-option label="高一" value="高一" />
            <el-option label="高二" value="高二" />
            <el-option label="高三" value="高三" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button @click="resetFilters">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- Table -->
    <el-card shadow="never">
      <el-table :data="list" style="width: 100%" border stripe v-loading="loading">
        <el-table-column prop="name" label="试卷名称" min-width="180" show-overflow-tooltip />
        <el-table-column prop="subject" label="科目" width="100" />
        <el-table-column prop="grade" label="年级" width="100" />
        <el-table-column prop="examDate" label="考试日期" width="120">
          <template #default="{ row }">
            {{ row.examDate ? formatDate(row.examDate) : '-' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row)" size="small">
              {{ getStatusText(row) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="180">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" plain @click="viewDetail(row)">
              {{ hasContent(row) ? '查看' : '编辑' }}
            </el-button>
            <el-button size="small" type="danger" plain @click="deleteItem(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- Pagination -->
      <div class="flex justify-end mt-4">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next"
          @size-change="fetchList"
          @current-change="fetchList"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus } from '@element-plus/icons-vue';
import { examReviewApi } from '@/api/exam-review';

const router = useRouter();
const list = ref<any[]>([]);
const loading = ref(false);

const filters = ref({
  subject: '',
  grade: ''
});

const pagination = ref({
  page: 1,
  pageSize: 10,
  total: 0
});

// 判断是否有内容（已上传图片或已识别）
const hasContent = (row: any) => {
  return (row.images && row.images.length > 0) ||
         (row.recognizedContent?.fullMarkdown);
};

// 获取状态类型
const getStatusType = (row: any) => {
  if (row.analysisResults?.mergedAnalysis?.length > 0) {
    return 'success';
  }
  if (row.recognizedContent?.fullMarkdown) {
    return 'warning';
  }
  if (row.images && row.images.length > 0) {
    return 'info';
  }
  return 'info';
};

// 获取状态文本
const getStatusText = (row: any) => {
  if (row.analysisResults?.mergedAnalysis?.length > 0) {
    return '已完成';
  }
  if (row.recognizedContent?.fullMarkdown) {
    return '识别中';
  }
  if (row.images && row.images.length > 0) {
    return '进行中';
  }
  return '草稿';
};

// 格式化日期
const formatDate = (date: string | Date) => {
  if (!date) return '-';
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// 格式化日期时间
const formatDateTime = (date: string | Date) => {
  if (!date) return '-';
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// 获取列表
const fetchList = async () => {
  loading.value = true;
  try {
    const response = await examReviewApi.findAll(
      pagination.value.page,
      pagination.value.pageSize
    );

    // 使用后端返回的分页数据
    list.value = response.data;
    pagination.value.total = response.total;

    // 前端筛选（如果后端不支持筛选）
    if (filters.value.subject || filters.value.grade) {
      let filtered = response.data;
      if (filters.value.subject) {
        filtered = filtered.filter(item => item.subject === filters.value.subject);
      }
      if (filters.value.grade) {
        filtered = filtered.filter(item => item.grade === filters.value.grade);
      }
      list.value = filtered;
      pagination.value.total = filtered.length;
    }
  } catch (error) {
    console.error('Fetch list error:', error);
    ElMessage.error('获取列表失败');
  } finally {
    loading.value = false;
  }
};

// 重置筛选
const resetFilters = () => {
  filters.value = { subject: '', grade: '' };
  pagination.value.page = 1;
  fetchList();
};

// 新建考试
const createNew = () => {
  router.push('/exam-review/create');
};

// 查看详情
const viewDetail = (row: any) => {
  router.push(`/exam-review/${row._id}`);
};

// 删除
const deleteItem = async (row: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除「${row.name}」吗？此操作不可恢复。`,
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    );

    await examReviewApi.remove(row._id);
    ElMessage.success('删除成功');
    fetchList();
  } catch (error: any) {
    if (error !== 'cancel') {
      console.error('Delete error:', error);
      ElMessage.error('删除失败');
    }
  }
};

onMounted(() => {
  fetchList();
});
</script>
