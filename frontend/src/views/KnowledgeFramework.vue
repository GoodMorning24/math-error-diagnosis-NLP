<template>
  <div class="p-8 max-w-7xl mx-auto">
    <div class="flex justify-between items-center mb-8">
      <div>
        <h1 class="text-3xl font-bold text-gray-900">知识点框架</h1>
        <p class="text-gray-500 mt-2">维护高中数学知识体系，支持多级目录管理</p>
      </div>
      <el-button type="primary" @click="openAddDialog(null)">
        <el-icon class="mr-1"><Plus /></el-icon> 添加一级知识点
      </el-button>
    </div>

    <el-card shadow="never">
      <el-tree
        :data="treeData"
        :props="defaultProps"
        node-key="_id"
        default-expand-all
        :expand-on-click-node="false"
      >
        <template #default="{ node, data }">
          <span class="custom-tree-node flex items-center justify-between w-full pr-4">
            <span class="text-sm">{{ node.label }}</span>
            <span>
              <el-button link type="primary" size="small" @click="openAddDialog(data)">
                添加子项
              </el-button>
              <el-button link type="warning" size="small" @click="editKP(data)">
                编辑
              </el-button>
              <el-button link type="danger" size="small" @click="deleteKP(data)">
                删除
              </el-button>
            </span>
          </span>
        </template>
      </el-tree>
    </el-card>

    <!-- Add/Edit Dialog -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑知识点' : '添加知识点'" width="500px">
      <el-form :model="form" label-position="top">
        <el-form-item label="名称" required>
          <el-input v-model="form.name" placeholder="请输入知识点名称" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="3" placeholder="请输入描述（可选）" />
        </el-form-item>
        <el-form-item label="关键词">
          <el-select
            v-model="form.keywords"
            multiple
            filterable
            allow-create
            default-first-option
            placeholder="请输入关键词并回车"
          >
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="flex justify-end">
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" @click="submitForm" :loading="saving">确定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import axios from 'axios';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus } from '@element-plus/icons-vue';

const treeData = ref([]);
const dialogVisible = ref(false);
const isEdit = ref(false);
const saving = ref(false);
const currentParent = ref<any>(null);

const form = ref({
  _id: '',
  name: '',
  parentId: null as string | null,
  level: 1,
  description: '',
  keywords: []
});

const defaultProps = {
  children: 'children',
  label: 'name',
};

const fetchTree = async () => {
  try {
    const res = await axios.get('/api/knowledge-points/tree');
    treeData.value = res.data;
  } catch (error) {
    ElMessage.error('加载失败');
  }
};

const openAddDialog = (parent: any) => {
  currentParent.value = parent;
  isEdit.value = false;
  form.value = {
    _id: '',
    name: '',
    parentId: parent ? parent._id : null,
    level: parent ? parent.level + 1 : 1,
    description: '',
    keywords: []
  };
  dialogVisible.value = true;
};

const editKP = (data: any) => {
  isEdit.value = true;
  form.value = { ...data };
  dialogVisible.value = true;
};

const submitForm = async () => {
  if (!form.value.name) return ElMessage.warning('名称不能为空');
  saving.value = true;
  try {
    if (isEdit.value) {
      // await axios.put(`/api/knowledge-points/${form.value._id}`, form.value);
      // For now we only have Post
      await axios.post('/api/knowledge-points', form.value);
    } else {
      await axios.post('/api/knowledge-points', form.value);
    }
    ElMessage.success('操作成功');
    dialogVisible.value = false;
    fetchTree();
  } catch (error) {
    ElMessage.error('操作失败');
  } finally {
    saving.value = false;
  }
};

const deleteKP = (data: any) => {
  ElMessageBox.confirm('确定要删除该知识点及其所有子项吗？', '警告', {
    type: 'warning'
  }).then(async () => {
    // await axios.delete(`/api/knowledge-points/${data._id}`);
    ElMessage.success('已删除 (模拟)');
    fetchTree();
  });
};

onMounted(fetchTree);
</script>

<style scoped>
.custom-tree-node {
  font-size: 14px;
}
:deep(.el-tree-node__content) {
  height: 40px;
}
</style>
