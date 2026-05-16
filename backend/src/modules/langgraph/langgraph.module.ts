import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

// Import LLM module for dependencies
import { LLMModule } from '../llm/llm.module';

// Import controller
import { MathRecommendationController } from './math-recommendation.controller';

// Import all services
import { LangGraphExecutorService } from './services/langgraph-executor.service';
import { MathRecommendationGraphService } from './services/math-recommendation-graph.service';
import { WorkflowVisualizationService } from './services/workflow-visualization.service';
import { DynamicRoutingService } from './services/dynamic-routing.service';
import { ParallelExecutionService } from './services/parallel-execution.service';
import { SmartErrorHandlingService } from './services/smart-error-handling.service';
import { WorkflowStreamingService } from './services/workflow-streaming.service';

// Import all nodes
import {
  AnalyzeNode,
  FilterConstraintsNode,
  SimilarProblemsNode,
  VariantProblemsNode,
  FormatReportNode,
  QualityAssessmentNode,
  HumanReviewNode,
} from './nodes';

@Module({
  imports: [
    ConfigModule,
    LLMModule, // Import for LLM service dependencies
    MongooseModule.forFeature([]),
  ],
  controllers: [MathRecommendationController],
  providers: [
    // Core services
    LangGraphExecutorService,
    MathRecommendationGraphService,
    WorkflowVisualizationService,

    // Enhancement services
    DynamicRoutingService,
    ParallelExecutionService,
    SmartErrorHandlingService,
    WorkflowStreamingService,

    // Workflow nodes
    AnalyzeNode,
    FilterConstraintsNode,
    SimilarProblemsNode,
    VariantProblemsNode,
    FormatReportNode,
    QualityAssessmentNode,
    HumanReviewNode,
  ],
  exports: [
    LangGraphExecutorService,
    MathRecommendationGraphService,
    WorkflowVisualizationService,
    DynamicRoutingService,
    ParallelExecutionService,
    SmartErrorHandlingService,
    WorkflowStreamingService,
  ],
})
export class LangGraphModule {}
