import { Injectable } from '@nestjs/common';
import { BaseWorkflowNode } from './base-workflow-node';
import {
  MathRecommendationState,
  NodeConfig,
  RecommendationReport,
} from '../types';

/**
 * Node for formatting final recommendation report (Step 5)
 * Aggregates all previous outputs into a comprehensive report
 */
@Injectable()
export class FormatReportNode extends BaseWorkflowNode {
  async execute(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    const stepId = 'format-report';
    const startTime = new Date().toISOString();

    try {
      this.validateInput(state);

      // Get problem counts from generation results
      const totalSimilar =
        state.similarProblems?.generationMetadata?.totalGenerated || 0;
      const totalVariants = state.variantProblems?.variants?.length || 0;

      if (
        !state.problemAnalysis ||
        !state.filterConstraints ||
        (!state.similarProblems && !state.variantProblems)
      ) {
        throw new Error(
          'All previous step outputs are required for report generation',
        );
      }

      this.logger.log(
        `Formatting final report for ${state.problemId} with ${totalSimilar} similar and ${totalVariants} variants`,
      );

      if (!state.originalProblem) {
        throw new Error('Original problem is required for report generation');
      }

      this.logger.log(`Formatting final report for ${state.problemId}`);

      // Calculate execution metadata
      const endTime = new Date().toISOString();
      const duration =
        new Date(endTime).getTime() -
        new Date(state.executionMetrics.startTime || startTime).getTime();

      // Check if parallel optimization was used
      const parallelOptimizationUsed =
        state.executionMetrics.parallelExecutionsUsed?.length > 0;

      // Check if error recovery was used
      const errorRecoveryUsed = state.errorHistory.length > 0;

      // Calculate overall quality score
      const qualityScore = this.calculateOverallQualityScore(state);

      // Determine quality assurance metrics
      const qualityAssurance = this.assessQualityAssurance(state, qualityScore);

      // Create comprehensive recommendation report
      const finalReport: RecommendationReport = {
        problemId: state.problemId,
        runId: state.runId,
        originalProblem: state.originalProblem,
        analysis: state.problemAnalysis,
        constraints: state.filterConstraints,
        similarProblems: state.similarProblems,
        variants: state.variantProblems,
        executionMetadata: {
          startTime: state.executionMetrics.startTime || startTime,
          endTime,
          duration,
          stepExecutionTimes: state.executionMetrics.stepDurations,
          parallelOptimizationUsed,
          errorRecoveryUsed,
        },
        qualityAssurance,
      };

      const executionMetrics = this.updateMetrics(state, stepId, startTime);

      this.logExecution(
        stepId,
        executionMetrics.executionMetrics!.stepDurations![stepId],
        true,
        {
          totalProblems:
            finalReport.similarProblems.generationMetadata.totalGenerated +
            finalReport.variants.variants.length,
          qualityScore,
          humanReviewRequired: qualityAssurance.humanReviewRequired,
        },
      );

      return {
        finalReport,
        currentStep: stepId,
        ...executionMetrics,
      };
    } catch (error) {
      const workflowError = this.handleError(error as Error, stepId, {
        problemId: state.problemId,
        completedSteps: state.completedSteps,
      });

      const executionMetrics = this.updateMetrics(state, stepId, startTime);
      this.logExecution(
        stepId,
        executionMetrics.executionMetrics!.stepDurations![stepId],
        false,
      );

      return {
        lastError: workflowError,
        errorHistory: [...state.errorHistory, workflowError],
        ...executionMetrics,
      };
    }
  }

  /**
   * Calculate overall quality score across all workflow outputs
   */
  private calculateOverallQualityScore(state: MathRecommendationState): number {
    const weights = {
      analysis: 0.3,
      similarProblems: 0.35,
      variants: 0.35,
    };

    let totalScore = 0;
    let totalWeight = 0;

    // Analysis quality score
    if (state.problemAnalysis?.qualityScore) {
      totalScore += state.problemAnalysis.qualityScore * weights.analysis;
      totalWeight += weights.analysis;
    }

    // Similar problems quality score
    if (state.similarProblems?.generationMetadata.qualityMetrics) {
      const similarQuality = this.calculateSimilarProblemsQuality(
        state.similarProblems.generationMetadata.qualityMetrics,
      );
      totalScore += similarQuality * weights.similarProblems;
      totalWeight += weights.similarProblems;
    }

    // Variants quality score
    if (state.variantProblems?.generationMetadata.innovationScore) {
      totalScore +=
        state.variantProblems.generationMetadata.innovationScore *
        weights.variants;
      totalWeight += weights.variants;
    }

    return totalWeight > 0 ? totalScore / totalWeight : 0;
  }

  /**
   * Calculate quality score for similar problems
   */
  private calculateSimilarProblemsQuality(qualityMetrics: any): number {
    // Weight different quality aspects
    const similarityScore = Math.min(1, qualityMetrics.averageSimilarity / 0.8); // Target 80% similarity
    const diversityScore = qualityMetrics.diversityScore;
    const progressionScore = qualityMetrics.difficultyProgression ? 1 : 0.5;

    return (
      similarityScore * 0.4 + diversityScore * 0.4 + progressionScore * 0.2
    );
  }

  /**
   * Assess quality assurance and identify issues
   */
  private assessQualityAssurance(
    state: MathRecommendationState,
    qualityScore: number,
  ) {
    const issues: string[] = [];
    let humanReviewRequired = false;
    let humanReviewReason: string | undefined;

    // Check overall quality threshold
    if (qualityScore < 0.7) {
      humanReviewRequired = true;
      humanReviewReason = `Low overall quality score: ${qualityScore.toFixed(2)}`;
      issues.push(
        `Quality score ${qualityScore.toFixed(2)} is below threshold (0.7)`,
      );
    }

    // Check for analysis issues
    if (state.problemAnalysis && state.problemAnalysis.qualityScore < 0.6) {
      issues.push('Analysis quality is below acceptable level');
    }

    // Check for insufficient problem generation
    const totalSimilar =
      state.similarProblems?.generationMetadata.totalGenerated || 0;
    const totalVariants = state.variantProblems?.variants.length || 0;

    if (totalSimilar < 6) {
      // Expect at least 6 similar problems (2 per level)
      issues.push(`Insufficient similar problems generated: ${totalSimilar}/6`);
      if (!humanReviewRequired) {
        humanReviewRequired = true;
        humanReviewReason = 'Insufficient problem generation';
      }
    }

    if (totalVariants < 4) {
      // Expect at least 4 variants (1 per type)
      issues.push(
        `Insufficient variant problems generated: ${totalVariants}/4`,
      );
      if (!humanReviewRequired) {
        humanReviewRequired = true;
        humanReviewReason = 'Insufficient variant generation';
      }
    }

    // Check for error recovery usage
    if (state.errorHistory.length > 2) {
      issues.push(`Multiple errors encountered: ${state.errorHistory.length}`);
    }

    // Check difficulty progression in similar problems
    if (
      state.similarProblems?.generationMetadata.qualityMetrics
        .difficultyProgression === false
    ) {
      issues.push('Similar problems do not show proper difficulty progression');
    }

    return {
      humanReviewRequired:
        humanReviewRequired || state.humanReviewRequired || false,
      humanReviewReason,
      qualityScore,
      issues,
    };
  }
}
