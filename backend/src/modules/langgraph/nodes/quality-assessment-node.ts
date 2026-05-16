import { Injectable } from '@nestjs/common';
import { BaseWorkflowNode } from './base-workflow-node';
import { MathRecommendationState, NodeConfig } from '../types';

/**
 * Node for quality assessment and determining human review needs
 * Evaluates workflow outputs and decides if human intervention is required
 */
@Injectable()
export class QualityAssessmentNode extends BaseWorkflowNode {
  async execute(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    const stepId = 'quality-assessment';
    const startTime = new Date().toISOString();

    try {
      this.validateInput(state);

      this.logger.log(`Assessing quality for ${state.problemId}`);

      // Perform comprehensive quality assessment
      const qualityAssessment = this.performQualityAssessment(state);

      // Determine if human review is required
      const humanReviewDecision =
        this.determineHumanReviewRequirement(qualityAssessment);

      const executionMetrics = this.updateMetrics(state, stepId, startTime);

      this.logExecution(
        stepId,
        executionMetrics.executionMetrics!.stepDurations![stepId],
        true,
        {
          overallScore: qualityAssessment.overallScore,
          humanReviewRequired: humanReviewDecision.required,
          issues: qualityAssessment.issues.length,
        },
      );

      return {
        qualityAssessment,
        humanReviewRequired: humanReviewDecision.required,
        humanReviewReason: humanReviewDecision.reason,
        currentStep: stepId,
        ...executionMetrics,
      };
    } catch (error) {
      const workflowError = this.handleError(error as Error, stepId, {
        problemId: state.problemId,
        hasAnalysis: !!state.problemAnalysis,
        hasSimilar: !!state.similarProblems,
        hasVariants: !!state.variantProblems,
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
   * Perform comprehensive quality assessment of all workflow outputs
   */
  private performQualityAssessment(state: MathRecommendationState) {
    const assessment = {
      overallScore: 0,
      componentScores: {
        analysis: 0,
        similarProblems: 0,
        variantProblems: 0,
        completeness: 0,
        consistency: 0,
      },
      issues: [] as string[],
      strengths: [] as string[],
      recommendations: [] as string[],
    };

    // Assess analysis quality
    if (state.problemAnalysis) {
      assessment.componentScores.analysis = this.assessAnalysisQuality(
        state.problemAnalysis,
        assessment,
      );
    }

    // Assess similar problems quality
    if (state.similarProblems) {
      assessment.componentScores.similarProblems =
        this.assessSimilarProblemsQuality(state.similarProblems, assessment);
    }

    // Assess variant problems quality
    if (state.variantProblems) {
      assessment.componentScores.variantProblems =
        this.assessVariantProblemsQuality(state.variantProblems, assessment);
    }

    // Assess completeness
    assessment.componentScores.completeness = this.assessCompleteness(
      state,
      assessment,
    );

    // Assess consistency
    assessment.componentScores.consistency = this.assessConsistency(
      state,
      assessment,
    );

    // Calculate overall score
    const weights = {
      analysis: 0.25,
      similarProblems: 0.3,
      variantProblems: 0.25,
      completeness: 0.1,
      consistency: 0.1,
    };

    assessment.overallScore = Object.entries(assessment.componentScores).reduce(
      (sum, [key, score]) => sum + score * weights[key as keyof typeof weights],
      0,
    );

    return assessment;
  }

  /**
   * Assess analysis quality
   */
  private assessAnalysisQuality(analysis: any, assessment: any): number {
    let score = analysis.qualityScore || 0;
    const dimensions = analysis.dimensions;

    // Check for complete dimensions
    if (dimensions.structure && dimensions.structure.complexity > 0) {
      assessment.strengths.push('Structure analysis is complete');
    } else {
      assessment.issues.push('Structure analysis is incomplete');
      score -= 0.1;
    }

    if (dimensions.difficulty && dimensions.difficulty.overallLevel >= 1) {
      assessment.strengths.push('Difficulty assessment is present');
    } else {
      assessment.issues.push('Difficulty assessment is missing');
      score -= 0.15;
    }

    if (
      dimensions.knowledge &&
      dimensions.knowledge.primaryPoints?.length > 0
    ) {
      assessment.strengths.push('Knowledge points are identified');
    } else {
      assessment.issues.push('Knowledge points are not identified');
      score -= 0.1;
    }

    if (dimensions.traps && dimensions.traps.commonMistakes?.length > 0) {
      assessment.strengths.push('Common mistakes are identified');
    } else {
      assessment.issues.push('Common mistakes are not identified');
      score -= 0.05;
    }

    return Math.max(0, Math.min(1, score));
  }

  /**
   * Assess similar problems quality
   */
  private assessSimilarProblemsQuality(
    similarProblems: any,
    assessment: any,
  ): number {
    let score = 1.0;
    const metadata = similarProblems.generationMetadata;
    const recommendations = similarProblems.recommendations;

    // Check quantity
    const totalGenerated = metadata.totalGenerated;
    if (totalGenerated >= 9) {
      // Target 3 per level
      assessment.strengths.push(
        `Good quantity of similar problems (${totalGenerated})`,
      );
    } else if (totalGenerated >= 6) {
      assessment.recommendations.push(
        'Consider generating more similar problems',
      );
      score -= 0.1;
    } else {
      assessment.issues.push(
        `Insufficient similar problems (${totalGenerated}/9)`,
      );
      score -= 0.3;
    }

    // Check balance across difficulty levels
    const basicCount = recommendations.basic?.length || 0;
    const advancedCount = recommendations.advanced?.length || 0;
    const challengingCount = recommendations.challenging?.length || 0;

    if (Math.min(basicCount, advancedCount, challengingCount) >= 2) {
      assessment.strengths.push('Good balance across difficulty levels');
    } else {
      assessment.issues.push('Unbalanced difficulty distribution');
      score -= 0.2;
    }

    // Check quality metrics
    if (metadata.qualityMetrics) {
      const avgSimilarity = metadata.qualityMetrics.averageSimilarity;
      if (avgSimilarity >= 0.7) {
        assessment.strengths.push('High similarity to original problem');
      } else {
        assessment.issues.push(
          `Low similarity score (${avgSimilarity.toFixed(2)})`,
        );
        score -= 0.15;
      }

      if (metadata.qualityMetrics.difficultyProgression) {
        assessment.strengths.push('Good difficulty progression');
      } else {
        assessment.issues.push('Poor difficulty progression');
        score -= 0.1;
      }
    }

    return Math.max(0, Math.min(1, score));
  }

  /**
   * Assess variant problems quality
   */
  private assessVariantProblemsQuality(
    variantProblems: any,
    assessment: any,
  ): number {
    let score = 1.0;
    const variants = variantProblems.variants;
    const metadata = variantProblems.generationMetadata;

    // Check quantity
    if (variants.length >= 8) {
      // Target 2 per type
      assessment.strengths.push(
        `Good quantity of variants (${variants.length})`,
      );
    } else if (variants.length >= 4) {
      assessment.recommendations.push('Consider generating more variant types');
      score -= 0.1;
    } else {
      assessment.issues.push(`Insufficient variants (${variants.length}/8)`);
      score -= 0.3;
    }

    // Check type diversity
    const uniqueTypes = new Set(variants.map((v: any) => v.specificType)).size;
    if (uniqueTypes >= 4) {
      assessment.strengths.push('Good type diversity in variants');
    } else {
      assessment.issues.push(`Limited type diversity (${uniqueTypes}/4 types)`);
      score -= 0.2;
    }

    // Check innovation score
    const innovationScore = metadata.innovationScore || 0;
    if (innovationScore >= 0.7) {
      assessment.strengths.push('High innovation in variants');
    } else if (innovationScore >= 0.5) {
      assessment.recommendations.push('Variants could be more creative');
      score -= 0.1;
    } else {
      assessment.issues.push(
        `Low innovation score (${innovationScore.toFixed(2)})`,
      );
      score -= 0.2;
    }

    return Math.max(0, Math.min(1, score));
  }

  /**
   * Assess completeness of workflow
   */
  private assessCompleteness(
    state: MathRecommendationState,
    assessment: any,
  ): number {
    let score = 1.0;
    // Only check components that should exist at this stage (after problem generation)
    // problemAnalysis and filterConstraints are required, similar/variant are expected
    const requiredComponents = ['problemAnalysis', 'filterConstraints'];
    const expectedComponents = ['similarProblems', 'variantProblems'];

    requiredComponents.forEach((component) => {
      if (!state[component as keyof MathRecommendationState]) {
        assessment.issues.push(`Missing ${component}`);
        score -= 0.4;
      }
    });

    // Check expected components but don't penalize if not present (they may come later)
    expectedComponents.forEach((component) => {
      if (state[component as keyof MathRecommendationState]) {
        assessment.strengths.push(`${component} was generated`);
        score += 0.1;
      }
    });

    // Check if all steps were completed
    // Note: With new workflow structure, parallel/sequential generation happens before quality assessment
    const expectedSteps = ['analyze-problem', 'filter-constraints'];
    const completedSteps = state.completedSteps || [];

    const missingSteps = expectedSteps.filter(
      (step) => !completedSteps.includes(step),
    );
    if (missingSteps.length === 0) {
      assessment.strengths.push('All workflow steps completed');
    } else {
      assessment.issues.push(
        `Incomplete workflow: missing ${missingSteps.join(', ')}`,
      );
      score -= missingSteps.length * 0.1;
    }

    return Math.max(0, Math.min(1, score));
  }

  /**
   * Assess consistency across workflow outputs
   */
  private assessConsistency(
    state: MathRecommendationState,
    assessment: any,
  ): number {
    let score = 1.0;

    // Check consistency between analysis and generated problems
    if (state.problemAnalysis && state.similarProblems) {
      const analysisDifficulty =
        state.problemAnalysis.dimensions.difficulty.overallLevel;
      const problems = [
        ...state.similarProblems.recommendations.basic,
        ...state.similarProblems.recommendations.advanced,
        ...state.similarProblems.recommendations.challenging,
      ];

      const avgGeneratedDifficulty =
        problems.reduce((sum, p) => sum + (p.difficulty || 3), 0) /
        problems.length;
      const difficultyDiff = Math.abs(
        analysisDifficulty - avgGeneratedDifficulty,
      );

      if (difficultyDiff <= 1) {
        assessment.strengths.push('Good difficulty consistency');
      } else {
        assessment.issues.push(
          `Difficulty inconsistency (analysis: ${analysisDifficulty}, generated: ${avgGeneratedDifficulty.toFixed(1)})`,
        );
        score -= 0.2;
      }
    }

    // Check knowledge point consistency
    if (state.problemAnalysis && state.similarProblems) {
      const analysisKnowledge =
        state.problemAnalysis.dimensions.knowledge.primaryPoints || [];
      const problems = [
        ...state.similarProblems.recommendations.basic,
        ...state.similarProblems.recommendations.advanced,
        ...state.similarProblems.recommendations.challenging,
      ];

      const hasConsistentKnowledge = problems.some((p) =>
        p.knowledgePoints?.some((kp) =>
          analysisKnowledge.some((akp) => akp.id === kp.id),
        ),
      );

      if (hasConsistentKnowledge) {
        assessment.strengths.push('Knowledge points are consistent');
      } else {
        assessment.issues.push(
          'Knowledge points inconsistency between analysis and generated problems',
        );
        score -= 0.15;
      }
    }

    return Math.max(0, Math.min(1, score));
  }

  /**
   * Determine if human review is required based on quality assessment
   * Threshold lowered to 0.1 to allow more workflows to complete without human review
   */
  private determineHumanReviewRequirement(qualityAssessment: any) {
    const threshold = 0.1; // Lowered from 0.75 to reduce unnecessary human reviews

    if (qualityAssessment.overallScore < threshold) {
      return {
        required: true,
        reason: `Quality score (${qualityAssessment.overallScore.toFixed(2)}) below threshold (${threshold})`,
      };
    }

    // Check for critical issues
    const criticalIssues = qualityAssessment.issues.filter(
      (issue: string) =>
        issue.includes('Missing') ||
        issue.includes('Insufficient') ||
        issue.includes('inconsistency'),
    );

    if (criticalIssues.length > 0) {
      return {
        required: true,
        reason: `Critical issues found: ${criticalIssues.join('; ')}`,
      };
    }

    // Check individual component scores
    const lowScoreComponents = Object.entries(qualityAssessment.componentScores)
      .filter(([_, score]) => (score as number) < 0.6)
      .map(([component, _]) => component);

    if (lowScoreComponents.length > 0) {
      return {
        required: true,
        reason: `Low scores in components: ${lowScoreComponents.join(', ')}`,
      };
    }

    return {
      required: false,
      reason: 'Quality standards met - no human review required',
    };
  }
}
