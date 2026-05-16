import { ImageKit } from './image-kit';
import type { BBoxPoints } from '../shared/types/image-schema';

/**
 * Aliyun OCR API Response structure
 */
export interface AliyunOcrResponse {
  page_list: Array<{
    subject_list: Array<{
      ids: string[];
      is_multipage: boolean;
      text: string;
      type?: string;
      score?: number;
      content_list_info: Array<{
        pos: Array<{ x: number; y: number }>;
      }>;
    }>;
  }>;
}

/**
 * Cross-page question part information
 */
export interface CrossPagePart {
  imageUrl: string;
  bboxPoints: BBoxPoints[];
  sourceImageIndex: number;
  sourceSubjectIndex: number;
  text: string;
}

/**
 * Cross-page question detected
 */
export interface CrossPageQuestionInfo {
  questionId: string;
  questionIndices: Array<[imgIdx: number, subjectIdx: number]>; // [image index, subject index]
  totalParts: number;
}

/**
 * Merged cross-page question
 */
export interface MergedCrossPageQuestion {
  id: string;
  number: number;
  type: string;
  content: string;
  options?: string[];
  maxScore: number;
  isCrossPage: true;
  crossPageParts: CrossPagePart[];
  mergedImageUrl?: string;
  imageUrl: string; // Primary image URL (usually first part)
  bboxPoints?: BBoxPoints[];
  confirmed?: boolean;
  isEdited?: boolean;
}

/**
 * Manager for handling cross-page questions in Aliyun OCR results
 */
export class CrossPageQuestionManager {
  /**
   * Detect cross-page questions from multiple OCR results
   * @param ocrResults Array of OCR responses from multiple images
   * @returns Array of cross-page question information
   */
  static detectCrossPageQuestions(ocrResults: Array<{
    ocrData?: AliyunOcrResponse;
    imageUrl: string;
  }>): CrossPageQuestionInfo[] {
    const crossPageMap = new Map<string, Array<[imgIdx: number, subjectIdx: number]>>();

    // Iterate through all OCR results
    for (let imgIdx = 0; imgIdx < ocrResults.length; imgIdx++) {
      const { ocrData } = ocrResults[imgIdx];
      if (!ocrData?.page_list?.[0]?.subject_list) continue;

      const subjectList = ocrData.page_list[0].subject_list;

      for (let subjectIdx = 0; subjectIdx < subjectList.length; subjectIdx++) {
        const subject = subjectList[subjectIdx];

        // Check if this is a multi-page question
        if (subject.is_multipage && subject.ids?.length > 0) {
          const questionId = subject.ids[0];

          if (!crossPageMap.has(questionId)) {
            crossPageMap.set(questionId, []);
          }

          crossPageMap.get(questionId)!.push([imgIdx, subjectIdx]);
        }
      }
    }

    // Convert map to array
    return Array.from(crossPageMap.entries()).map(([questionId, indices]) => ({
      questionId,
      questionIndices: indices,
      totalParts: indices.length,
    }));
  }

  /**
   * Build cross-page parts from detected cross-page questions
   * @param crossPageQuestions Detected cross-page question info
   * @param ocrResults Original OCR results with images
   * @param cropPadding Padding for cropping (default 15)
   * @returns Array of merged cross-page questions
   */
  static async buildCrossPageQuestions(
    crossPageQuestions: CrossPageQuestionInfo[],
    ocrResults: Array<{
      ocrData?: AliyunOcrResponse;
      imageUrl: string;
    }>,
    cropPadding: number = 15
  ): Promise<MergedCrossPageQuestion[]> {
    const mergedQuestions: MergedCrossPageQuestion[] = [];

    for (const crossPage of crossPageQuestions) {
      const parts: CrossPagePart[] = [];
      const allTexts: string[] = [];

      for (const [imgIdx, subjectIdx] of crossPage.questionIndices) {
        const result = ocrResults[imgIdx];
        if (!result?.ocrData?.page_list?.[0]?.subject_list?.[subjectIdx]) continue;

        const subject = result.ocrData.page_list[0].subject_list[subjectIdx];

        // Extract bbox points from content_list_info
        let bboxPoints: BBoxPoints[] = [];
        if (subject.content_list_info?.[0]?.pos) {
          const pos = subject.content_list_info[0].pos;
          if (pos.length >= 4) {
            bboxPoints = pos.map(p => ({ x: p.x, y: p.y })) as BBoxPoints[];
          }
        }

        // If no bboxPoints, generate from image dimensions (fallback)
        if (bboxPoints.length === 0) {
          const img = await ImageKit.loadImage(result.imageUrl);
          const { naturalWidth, naturalHeight } = img;
          bboxPoints = [
            { x: 0, y: 0 },
            { x: naturalWidth, y: 0 },
            { x: naturalWidth, y: naturalHeight },
            { x: 0, y: naturalHeight },
          ] as BBoxPoints[];
        }

        // Crop the image part
        let croppedImageUrl = result.imageUrl;
        try {
          const croppedBlob = await ImageKit.cropByBBoxPoints(result.imageUrl, bboxPoints, cropPadding);
          croppedImageUrl = URL.createObjectURL(croppedBlob);
        } catch (err) {
          console.warn(`Failed to crop cross-page part [${imgIdx}, ${subjectIdx}]:`, err);
        }

        parts.push({
          imageUrl: croppedImageUrl,
          bboxPoints,
          sourceImageIndex: imgIdx,
          sourceSubjectIndex: subjectIdx,
          text: subject.text || '',
        });

        allTexts.push(subject.text || '');
      }

      // Infer question type from first part
      const type = this.inferQuestionType(allTexts.join(' '));

      // Create merged question
      const mergedQuestion: MergedCrossPageQuestion = {
        id: `cross_${crossPage.questionId}`,
        number: 0, // Will be assigned by caller
        type,
        content: this.mergeContent(allTexts),
        maxScore: this.getDefaultScore(type),
        isCrossPage: true,
        crossPageParts: parts,
        imageUrl: parts[0]?.imageUrl || '',
        bboxPoints: parts[0]?.bboxPoints,
        confirmed: true,
      };

      mergedQuestions.push(mergedQuestion);
    }

    return mergedQuestions;
  }

  /**
   * Merge cross-page question images vertically
   * @param parts Cross-page parts with images
   * @param gap Gap between images in pixels (default 20)
   * @returns Blob URL of merged image
   */
  static async mergeCrossPageImages(
    parts: CrossPagePart[],
    gap: number = 20
  ): Promise<string> {
    if (parts.length === 0) {
      throw new Error('No parts to merge');
    }

    if (parts.length === 1) {
      return parts[0].imageUrl;
    }

    // Load all images as blobs
    const blobs: Blob[] = [];
    for (const part of parts) {
      const img = await ImageKit.loadImage(part.imageUrl);
      // If it's already a blob URL, convert to blob
      if (part.imageUrl.startsWith('blob:')) {
        const response = await fetch(part.imageUrl);
        const blob = await response.blob();
        blobs.push(blob);
      } else {
        // Convert image URL to blob
        const response = await fetch(part.imageUrl);
        const blob = await response.blob();
        blobs.push(blob);
      }
    }

    // Merge slices using ImageKit
    const mergedBlob = await ImageKit.mergeSlices(blobs, gap);
    return URL.createObjectURL(mergedBlob);
  }

  /**
   * Merge question content from multiple parts
   * @param contents Array of content strings from each part
   * @returns Merged content string
   */
  static mergeContent(contents: string[]): string {
    return contents
      .filter(c => c && c.trim().length > 0)
      .join('\n\n（接下页）\n\n');
  }

  /**
   * Infer question type from content
   * @param text Question text content
   * @returns Inferred question type
   */
  static inferQuestionType(text: string): string {
    if (!text) return 'essay';

    const lowerText = text.toLowerCase();

    // Check for multiple choice
    if (/多选|多项选择/.test(text)) {
      return 'multiple_choice';
    }

    // Check for single choice (has A, B, C, D options)
    if (/\(?[A-D]\)[.、.\s]|A\.\s*B\.\s*C\.\s*D\./.test(text)) {
      return 'choice';
    }

    // Check for fill-in-the-blank
    if (/\_{2,}|\(\s*\)|\[\s*\]|填空/.test(text)) {
      return 'fill';
    }

    // Check for essay/calculation
    if (/解|证明|计算|求|说明|分析/.test(text)) {
      return 'essay';
    }

    // Default to essay
    return 'essay';
  }

  /**
   * Get default score for question type
   * @param type Question type
   * @returns Default score
   */
  static getDefaultScore(type: string): number {
    const scores: Record<string, number> = {
      choice: 3,
      multiple_choice: 5,
      fill: 5,
      essay: 10,
    };
    return scores[type] || 10;
  }

  /**
   * Apply merged cross-page questions to existing questions array
   * This replaces the split parts with a single merged question
   * @param questions Existing questions array
   * @param crossPageQuestions Merged cross-page questions
   * @param ocrResults Original OCR results
   * @returns Updated questions array
   */
  static applyCrossPageQuestions(
    questions: any[],
    crossPageQuestions: MergedCrossPageQuestion[]
  ): any[] {
    // Collect IDs to remove (parts that were merged)
    const idsToRemove = new Set<string>();

    for (const crossPage of crossPageQuestions) {
      for (const part of crossPage.crossPageParts) {
        // Find questions that match this part and mark for removal
        const matchingQuestions = questions.filter(q =>
          q.originalImageUrl === part.imageUrl ||
          (q.bboxPoints && this.compareBBoxPoints(q.bboxPoints, part.bboxPoints))
        );
        matchingQuestions.forEach(q => idsToRemove.add(q.id));
      }
    }

    // Filter out removed questions and add merged ones
    const remainingQuestions = questions.filter(q => !idsToRemove.has(q.id));

    // Renumber questions
    let questionNumber = 1;
    for (const q of remainingQuestions) {
      q.number = questionNumber++;
    }

    // Assign numbers to cross-page questions
    for (const crossPage of crossPageQuestions) {
      crossPage.number = questionNumber++;
    }

    return [...remainingQuestions, ...crossPageQuestions];
  }

  /**
   * Compare two bboxPoints arrays for equality
   */
  static compareBBoxPoints(a: BBoxPoints[], b: BBoxPoints[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (Math.abs(a[i].x - b[i].x) > 1 || Math.abs(a[i].y - b[i].y) > 1) {
        return false;
      }
    }
    return true;
  }
}
