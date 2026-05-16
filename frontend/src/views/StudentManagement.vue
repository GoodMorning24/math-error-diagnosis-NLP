<template>
  <div class="p-8 max-w-7xl mx-auto">
    <div class="flex justify-between items-center mb-8">
      <div>
        <h1 class="text-3xl font-bold text-gray-900">学生管理</h1>
        <p class="text-gray-500 mt-2">管理学生基本信息与档案</p>
      </div>
      <el-button type="primary" size="large" @click="openCreateDialog">
        <el-icon class="mr-2"><Plus /></el-icon> 新增学生
      </el-button>
    </div>

    <!-- School Filter -->
    <el-card shadow="never" class="mb-4">
      <el-form :inline="true">
        <el-form-item label="学校筛选">
          <el-input
            v-model="filters.school"
            placeholder="输入学校名称"
            clearable
            @change="fetchStudents"
            class="!w-48"
          />
        </el-form-item>
        <el-form-item>
          <el-button @click="resetFilters">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <el-table :data="students" style="width: 100%" border stripe>
        <el-table-column prop="studentNumber" label="学号" width="150" sortable />
        <el-table-column prop="name" label="姓名" width="150" />
        <el-table-column prop="grade" label="年级" width="120" />
        <el-table-column prop="class" label="班级" width="120" />
        <el-table-column label="层次" width="180">
          <template #default="{ row }">
            <el-tag v-if="row.levelInfo?.levelCode" :type="levelTagType(row.levelInfo.levelCode)" effect="plain">
              {{ row.levelInfo.levelCode }} · {{ row.levelInfo.scoreBand }}
            </el-tag>
            <span v-else class="text-gray-400">未设置</span>
          </template>
        </el-table-column>
        <el-table-column prop="school" label="学校" width="180" />
        <el-table-column prop="remark" label="备注" min-width="200" show-overflow-tooltip />
        <el-table-column label="操作" width="360" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="success" plain @click="$router.push(`/students/${row._id}/mistakes`)">错题诊断</el-button>
            <el-button size="small" type="warning" plain @click="$router.push(`/students/${row._id}/exams`)">试卷管理</el-button>
            <el-button size="small" type="primary" plain @click="editStudent(row)">编辑</el-button>
            <el-button size="small" type="danger" plain @click="deleteStudent(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- Pagination -->
      <div class="flex justify-end mt-4">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="fetchStudents"
          @current-change="fetchStudents"
        />
      </div>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑学生' : '新增学生'" width="500px">
      <el-form :model="currentStudent" label-position="top">
        <el-form-item label="学号" required>
          <el-input v-model="currentStudent.studentNumber" placeholder="请输入唯一学号" />
        </el-form-item>
        <el-form-item label="姓名" required>
          <el-input v-model="currentStudent.name" placeholder="请输入姓名" />
        </el-form-item>
        <el-form-item label="年级">
          <el-select v-model="currentStudent.grade" placeholder="选择年级" class="w-full">
            <el-option label="高一" value="高一" />
            <el-option label="高二" value="高二" />
            <el-option label="高三" value="高三" />
          </el-select>
        </el-form-item>
        <el-form-item label="班级">
          <el-input v-model="currentStudent.class" placeholder="例如: 1班" />
        </el-form-item>
        <el-form-item label="层次（影响错因诊断策略）">
          <el-select v-model="currentStudentLevel" placeholder="选择学生层次" class="w-full">
            <el-option
              v-for="item in levelOptions"
              :key="item.code"
              :label="`${item.code} · ${item.range}分 · ${item.name}`"
              :value="item.code"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="学校">
          <el-input v-model="currentStudent.school" placeholder="输入学校名称" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="currentStudent.remark" type="textarea" :rows="3" placeholder="添加学生相关备注信息..." />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveStudent" :loading="saving">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import axios from 'axios';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus } from '@element-plus/icons-vue';

const levelOptions = [
  { code: 'L1', name: '尖子顶层', range: '135-150' },
  { code: 'L2', name: '高分上层', range: '120-134' },
  { code: 'L3', name: '良好层', range: '105-119' },
  { code: 'L4', name: '基础层', range: '90-104' },
  { code: 'L5', name: '薄弱层', range: '75-89' },
  { code: 'L6', name: '困难层', range: '60-74' },
  { code: 'L7', name: '待提升层', range: '0-59' },
];

const currentStudentLevel = ref('');

const levelTagType = (code: string) => {
  if (code === 'L1' || code === 'L2') return 'danger';
  if (code === 'L3' || code === 'L4') return 'warning';
  return 'info';
};

const students = ref([]);
const dialogVisible = ref(false);
const isEdit = ref(false);
const saving = ref(false);

const filters = ref({
  school: ''
});

const pagination = ref({
  page: 1,
  pageSize: 10,
  total: 0
});

const currentStudent = ref({
  _id: '',
  studentNumber: '',
  name: '',
  grade: '高二',
  class: '',
  school: '',
  remark: ''
});

const fetchStudents = async () => {
  try {
    const params = {
      school: filters.value.school || undefined,
      page: pagination.value.page,
      pageSize: pagination.value.pageSize
    };
    const res = await axios.get('/api/students', { params });
    students.value = res.data.data;
    pagination.value.total = res.data.total;
  } catch (error) {
    ElMessage.error('获取学生列表失败');
  }
};

const resetFilters = () => {
  filters.value = { school: '' };
  pagination.value.page = 1;
  fetchStudents();
};

const openCreateDialog = () => {
  isEdit.value = false;
  currentStudentLevel.value = '';
  currentStudent.value = {
    _id: '',
    studentNumber: '',
    name: '',
    grade: '高二',
    class: '',
    school: '',
    remark: ''
  };
  dialogVisible.value = true;
};

const editStudent = (student: any) => {
  isEdit.value = true;
  currentStudent.value = { ...student };
  currentStudentLevel.value = student.levelInfo?.levelCode || '';
  dialogVisible.value = true;
};

const saveStudent = async () => {
  if (!currentStudent.value.studentNumber || !currentStudent.value.name) {
    ElMessage.warning('学号和姓名必填');
    return;
  }

  saving.value = true;
  try {
    const { _id, levelInfo, ...rest } = currentStudent.value as any;
    const payload: any = { ...rest };

    // Build levelInfo from selected level code
    if (currentStudentLevel.value) {
      const opt = levelOptions.find(o => o.code === currentStudentLevel.value);
      if (opt) {
        payload.levelInfo = {
          levelCode: opt.code,
          levelName: opt.name,
          scoreBand: opt.range,
        };
      }
    }

    if (isEdit.value) {
      await axios.put(`/api/students/${_id}`, payload);
    } else {
      await axios.post('/api/students', payload);
    }
    ElMessage.success('保存成功');
    dialogVisible.value = false;
    fetchStudents();
  } catch (error) {
    ElMessage.error('保存失败');
  } finally {
    saving.value = false;
  }
};

const deleteStudent = (student: any) => {
  ElMessageBox.confirm('确定要删除该学生吗？', '警告', { type: 'warning' }).then(async () => {
    try {
      await axios.delete(`/api/students/${student._id}`);
      ElMessage.success('删除成功');
      fetchStudents();
    } catch (error) {
      ElMessage.error('删除失败');
    }
  });
};

onMounted(fetchStudents);
</script>
