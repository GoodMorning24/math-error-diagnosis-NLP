import { createRouter, createWebHistory } from 'vue-router';
import AnalysisDashboard from '../views/AnalysisDashboard.vue';

const routes = [
  {
    path: '/',
    name: 'Dashboard',
    component: AnalysisDashboard,
    meta: { title: '仪表盘' }
  },
  {
    path: '/exams',
    name: 'Exams',
    component: () => import('../views/ExamManagement.vue'),
    meta: { title: '试卷管理' }
  },
  {
    path: '/exams/create-from-image',
    name: 'ImageQuestionCreate',
    component: () => import('../views/ImageQuestionCreate.vue'),
    meta: { title: '图片创建题目' }
  },
  {
    path: '/grading',
    name: 'Grading',
    component: () => import('../views/Grading.vue'),
    meta: { title: '智能判题' }
  },
  {
    path: '/analysis/:studentAnswerId',
    name: 'AnalysisResult',
    component: () => import('../views/AnalysisResult.vue'),
    meta: { title: '错因分析结果' }
  },
  {
    path: '/knowledge-framework',
    name: 'KnowledgeFramework',
    component: () => import('../views/KnowledgeFramework.vue'),
    meta: { title: '知识点框架' }
  },
  {
    path: '/knowledge-atlas',
    name: 'KnowledgeAtlas',
    component: () => import('../views/KnowledgeAtlas.vue'),
    meta: { title: '知识图谱管理' }
  },
  {
    path: '/question-bank',
    name: 'QuestionBank',
    component: () => import('../views/QuestionBank.vue'),
    meta: { title: '题库管理' }
  },
  {
    path: '/students',
    name: 'Students',
    component: () => import('../views/StudentManagement.vue'),
    meta: { title: '学生管理' }
  },
  {
    path: '/students/:id/detail',
    name: 'StudentDetail',
    component: () => import('../views/StudentDetail.vue'),
    meta: { title: '学生详情' }
  },
  // Student detail pages (use StudentLayout component internally)
  {
    path: '/students/:id/mistakes',
    name: 'StudentMistakeBook',
    component: () => import('../views/StudentMistakeBook.vue'),
    meta: { title: '错题诊断' }
  },
  {
    path: '/students/:id/recommend',
    name: 'MistakeRecommendation',
    component: () => import('../views/MistakeRecommendation.vue'),
    meta: { title: '错题变式推荐' }
  },
  {
    path: '/students/:id/strategy',
    name: 'StudentStrategyDashboard',
    component: () => import('../views/StudentStrategyDashboard.vue'),
    meta: { title: '备考规划' }
  },
  {
    path: '/students/:id/print',
    name: 'PrintStation',
    component: () => import('../views/PrintStation.vue'),
    meta: { title: '打印下载' }
  },
  {
    path: '/students/:id/exams',
    name: 'StudentExamList',
    component: () => import('../views/StudentExamList.vue'),
    meta: { title: '试卷管理' }
  },
  {
    path: '/upload-answers',
    name: 'UploadAnswers',
    component: () => import('../views/StudentAnswerUpload.vue'),
    meta: { title: '答卷识别' }
  },
  // Exam Review Routes
  {
    path: '/exam-review',
    name: 'ExamReviewList',
    component: () => import('../views/ExamReviewList.vue'),
    meta: { title: '试卷点评' }
  },
  {
    path: '/exam-review/create',
    name: 'ExamReviewCreate',
    component: () => import('../views/ExamReview.vue'),
    meta: { title: '新建试卷点评' }
  },
  {
    path: '/exam-review/:id',
    name: 'ExamReviewDetail',
    component: () => import('../views/ExamReview.vue'),
    meta: { title: '试卷点评详情' }
  },
  {
    path: '/exams/:id/preview',
    name: 'ExamPreview',
    component: () => import('../views/ExamPreviewPage.vue'),
    meta: { title: '试卷预览' }
  },
  {
    path: '/exams/:id/knowledge-map',
    name: 'ExamKnowledgeMap',
    component: () => import('../views/ExamKnowledgeMap.vue'),
    meta: { title: '试卷知识点地图' }
  },
  {
    path: '/exams/:id/template',
    name: 'AnswerSheetTemplate',
    component: () => import('../views/AnswerSheetTemplate.vue'),
    meta: { title: '答题卡模板设置' }
  },
  {
    path: '/exams/:id/analysis',
    name: 'ExamAnalysisReport',
    component: () => import('../views/ExamAnalysisReport.vue'),
    meta: { title: '试卷分析报告' }
  },
  {
    path: '/patterns',
    name: 'PatternManagement',
    component: () => import('../views/PatternManagement.vue'),
    meta: { title: '题型与解题策略' }
  },
  {
    path: '/llm-config/providers',
    name: 'LLMProviderConfig',
    component: () => import('../views/LLMProviderConfig.vue'),
    meta: { title: 'LLM提供商配置' }
  },
  {
    path: '/llm-config/prompts',
    name: 'PromptTemplateConfig',
    component: () => import('../views/PromptTemplateConfig.vue'),
    meta: { title: '提示词模板配置' }
  },
  // Math Recommendation Workflow Routes
  {
    path: '/math-recommendation/:problemId?',
    name: 'MathRecommendation',
    component: () => import('../views/MathRecommendation.vue'),
    meta: { title: '数学题目推荐' }
  },
  {
    path: '/math-recommendation/:problemId/workflow/:runId',
    name: 'RecommendationWorkflowMonitor',
    component: () => import('../views/RecommendationWorkflowMonitor.vue'),
    meta: { title: '推荐工作流监控' }
  },
  {
    path: '/math-recommendation/history',
    name: 'RecommendationHistory',
    component: () => import('../views/RecommendationHistory.vue'),
    meta: { title: '推荐历史记录' }
  },
  {
    path: '/math-recommendation/:problemId/report/:runId',
    name: 'RecommendationReport',
    component: () => import('../views/RecommendationReport.vue'),
    meta: { title: '推荐报告' }
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
