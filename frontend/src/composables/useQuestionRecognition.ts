/**
 * Question Recognition Composable
 * Handles re-recognition of individual questions with preview and confirmation
 */

import { ref, type Ref } from 'vue';
import axios from 'axios';
import type { Question } from '@/shared/types';

export interface RecognitionPreview {
  originalQuestion: Question;
  recognizedQuestion: Question;
}

export interface UseQuestionRecognitionReturn {
  reRecognizeQuestion: (
    question: Question,
    allQuestions: Ref<Question[]> | Question[]
  ) => Promise<void>;
  confirmRecognition: (allQuestions: Ref<Question[]> | Question[]) => Promise<void>;
  cancelRecognition: () => void;
  isRecognizing: Ref<boolean>;
  isSaving: Ref<boolean>;
  recognitionError: Ref<string | null>;
  showPreview: Ref<boolean>;
  previewData: Ref<RecognitionPreview | null>;
}

/**
 * Composable for question re-recognition
 * Allows re-running OCR on a single question with preview and confirmation
 */
export function useQuestionRecognition(examId: Ref<string>): UseQuestionRecognitionReturn {
  const isRecognizing = ref(false);
  const isSaving = ref(false);
  const recognitionError = ref<string | null>(null);
  const showPreview = ref(false);
  const previewData = ref<RecognitionPreview | null>(null);

  /**
   * Helper function to unwrap ref or return array directly
   * Handles both Ref<Question[]> and Question[] (when Vue auto-unwraps props)
   */
  function unwrapQuestions(allQuestions: Ref<Question[]> | Question[]): Question[] {
    if (Array.isArray(allQuestions)) {
      return allQuestions;
    }
    if (allQuestions && typeof allQuestions === 'object' && 'value' in allQuestions) {
      return allQuestions.value as Question[];
    }
    return [];
  }

  /**
   * Re-recognize a single question
   * Shows preview dialog with original vs recognized content
   */
  const reRecognizeQuestion = async (
    question: Question,
    allQuestions: Ref<Question[]> | Question[]
  ): Promise<void> => {
    isRecognizing.value = true;
    recognitionError.value = null;
    showPreview.value = false;
    previewData.value = null;

    try {
      // Method 1: Use sliceData.blob if available (for freshly cut questions)
      if (question.sliceData?.blob) {
        await reRecognizeFromBlob(question, allQuestions);
      }
      // Method 2: Use imageUrl for questions from database
      else if (question.imageUrl) {
        await reRecognizeFromUrl(question);
      } else {
        recognitionError.value = '题目没有图片数据，无法重新识别';
      }
    } catch (error: any) {
      console.error('Re-recognition error:', error);
      recognitionError.value = error.response?.data?.message || error.message || '识别失败，请重试';
    } finally {
      isRecognizing.value = false;
    }
  };

  /**
   * Re-recognize from blob data (frontend editor)
   */
  async function reRecognizeFromBlob(
    question: Question,
    allQuestions: Ref<Question[]> | Question[]
  ): Promise<void> {
    const formData = new FormData();
    formData.append('files', question.sliceData!.blob);
    formData.append('examId', examId.value);

    // Handle cross-page slices if applicable
    if (question.sliceData!.isCrossPage && question.sliceData!.crossPageInfo) {
      formData.append('isCrossPage', 'true');
      formData.append('pageIndices', question.sliceData!.crossPageInfo!.pageIndices.join(','));
    }

    const res = await axios.post('/api/exams/recognize-slices', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });

    // Update examId if returned (new exam)
    if (res.data._id) {
      examId.value = res.data._id;
    }

    if (res.data.questions && res.data.questions.length > 0) {
      const recognizedQuestion = res.data.questions[0];
      showPreviewDialog(question, recognizedQuestion);
    } else {
      recognitionError.value = '识别失败，未返回题目数据';
    }
  }

  /**
   * Re-recognize from imageUrl (database questions)
   */
  async function reRecognizeFromUrl(
    question: Question,
  ): Promise<void> {
    const res = await axios.post('/api/exams/re-recognize', {
      imageUrl: question.imageUrl,
    });

    if (res.data) {
      // Build recognized question with preserved fields
      const recognizedQuestion: Question = {
        ...question,
        content: res.data.content || question.content,
        type: res.data.type || question.type,
        maxScore: res.data.maxScore ?? question.maxScore,
      };

      showPreviewDialog(question, recognizedQuestion);
    } else {
      recognitionError.value = '识别失败，未返回题目数据';
    }
  }

  /**
   * Show preview dialog with original vs recognized content
   */
  function showPreviewDialog(
    originalQuestion: Question,
    recognizedQuestion: Question
  ) {
    previewData.value = {
      originalQuestion,
      recognizedQuestion,
    };
    showPreview.value = true;
  }

  /**
   * Confirm and apply the recognition update
   * NOTE: allQuestions must be passed fresh from the parent component
   */
  async function confirmRecognition(allQuestions: Ref<Question[]> | Question[]) {
    if (!previewData.value) return;

    const questionsArray = unwrapQuestions(allQuestions);

    if (!questionsArray || !Array.isArray(questionsArray)) {
      console.error('allQuestions is not a valid array:', allQuestions);
      recognitionError.value = '数据更新失败：题目数组无效';
      return;
    }

    const { originalQuestion, recognizedQuestion } = previewData.value;

    // Find the actual index by question number (handles filtered arrays)
    const questionIndex = questionsArray.findIndex(q => q.number === originalQuestion.number);

    if (questionIndex === -1) {
      console.error(`Question not found in array: ${originalQuestion.number}`);
      recognitionError.value = '数据更新失败：找不到对应题目';
      return;
    }

    // Build updated question with preserved fields
    const updatedQuestion: Question = {
      ...recognizedQuestion,
      id: originalQuestion.id, // Preserve original ID
      number: originalQuestion.number, // Preserve original number
      imageUrl: originalQuestion.imageUrl, // Preserve original image
      bboxPoints: originalQuestion.bboxPoints, // Preserve original bbox
      recognitionStatus: 'normal' as any,
    };

    // Add sliceData back to the updated question
    if (originalQuestion.sliceData) {
      (updatedQuestion as any).sliceData = originalQuestion.sliceData;
    }

    // Update the array first (optimistic update)
    questionsArray.splice(questionIndex, 1, updatedQuestion);

    // Save to database
    isSaving.value = true;
    try {
      await axios.put(`/api/exams/${examId.value}`, {
        questions: questionsArray,
      });
      recognitionError.value = null;
    } catch (error: any) {
      console.error('Failed to save question update:', error);
      recognitionError.value = error.response?.data?.message || error.message || '保存失败';
      // Revert the change on error
      questionsArray.splice(questionIndex, 1, originalQuestion);
      return;
    } finally {
      isSaving.value = false;
    }

    // Reset state
    showPreview.value = false;
    previewData.value = null;
  }

  /**
   * Cancel the recognition update
   */
  function cancelRecognition() {
    showPreview.value = false;
    previewData.value = null;
  }

  return {
    reRecognizeQuestion,
    confirmRecognition,
    cancelRecognition,
    isRecognizing,
    isSaving,
    recognitionError,
    showPreview,
    previewData,
  };
}
