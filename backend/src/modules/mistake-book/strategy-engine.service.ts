import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  StudentStrategy,
  TargetStatus,
  StrategyType,
} from './schemas/student-strategy.schema';
import { DailyStudyPlan } from './schemas/daily-study-plan.schema';
import { StudentKnowledgeProfile } from './schemas/student-knowledge-profile.schema';
import { QuestionPattern } from '../question-pattern/schemas/question-pattern.schema';
import * as dayjs from 'dayjs';

@Injectable()
export class StrategyEngineService {
  constructor(
    @InjectModel(StudentStrategy.name)
    private studentStrategyModel: Model<StudentStrategy>,
    @InjectModel(DailyStudyPlan.name)
    private dailyPlanModel: Model<DailyStudyPlan>,
    @InjectModel(StudentKnowledgeProfile.name)
    private knowledgeProfileModel: Model<StudentKnowledgeProfile>,
    @InjectModel(QuestionPattern.name)
    private patternModel: Model<QuestionPattern>,
  ) {}

  /**
   * Assess if the target score is feasible given constraints
   * Algorithm: Cost_learn vs Time_avail
   */
  async assessTargetFeasibility(
    studentId: string,
    targetScore: number,
    deadline: Date,
    dailyHours: number,
  ): Promise<any> {
    const today = dayjs();
    const targetDate = dayjs(deadline);
    const daysRemaining = targetDate.diff(today, 'day');

    if (daysRemaining <= 0) {
      return {
        status: TargetStatus.IMPOSSIBLE,
        feasibility: 0,
        message: 'Deadline passed',
      };
    }

    // 1. Calculate Available Time (Hours)
    const timeAvail = daysRemaining * dailyHours;

    // 2. Calculate Learning Cost (Hours needed to bridge the gap)
    // Formula: Sum(Difficulty * TimeFactor * (1 - Mastery)) for all weak points
    // For MVP: We assume a simplified cost model per Knowledge Point (KP)

    // Fetch all KPs for the student
    const profiles = await this.knowledgeProfileModel
      .find({ studentId })
      .exec();

    // Fetch all Question Patterns to know the weight/importance
    const patterns = await this.patternModel.find().exec();

    let totalCost = 0;
    let currentEstimatedScore = 0;

    // Map profiles for O(1) access
    const profileMap = new Map(profiles.map((p) => [p.knowledgePointId, p]));

    for (const pattern of patterns) {
      // Assuming 1-to-1 mapping between Pattern and Knowledge Point for simplicity in MVP
      // In reality, a pattern has multiple KPs. We use pattern's main KP or ID.
      const kpId = pattern.coreKnowledgePoints?.[0];
      if (!kpId) continue;

      const profile = profileMap.get(kpId);
      const accuracy = profile?.stats?.accuracyRate || 0; // 0 if never attempted (Needs learning)
      const mastery = accuracy;

      const difficulty = pattern.difficultyLevel || 3;
      const timeFactor = 2.0; // Hardcoded avg hours to master a unit of difficulty

      // Cost to master this KP (100% mastery)
      // Cost = Difficulty * TimeFactor * (1 - CurrentMastery)
      const cost = difficulty * timeFactor * (1 - mastery);

      totalCost += cost;

      // Estimate current score capability
      const maxScore = pattern.averageScoreValue || 5;
      currentEstimatedScore += maxScore * mastery;
    }

    // 3. Feasibility Check
    // Can we cover the cost?
    // Actually, we don't need to master EVERYTHING. We just need to reach Target Score.
    // But for feasibility check, let's look at the "Gap".

    const scoreGap = targetScore - currentEstimatedScore;
    if (scoreGap <= 0) {
      return {
        status: TargetStatus.ACTIVE,
        feasibility: 100,
        message: 'Target already within reach',
      };
    }

    // Simple Linear Projection:
    // If TotalCost is to get MAX score, how much cost for Target Score?
    // This is complex. Let's rely on the Trade-Off algorithm to calculate minimal cost for Target.
    // For now, use a heuristic.

    // Heuristic: Can we clear 80% of the cost in available time?
    const feasibilityRatio = Math.min(100, (timeAvail / totalCost) * 100);

    let status = TargetStatus.ACTIVE;
    if (feasibilityRatio < 50) status = TargetStatus.IMPOSSIBLE;
    else if (feasibilityRatio < 80) status = TargetStatus.RISKY;

    // Save/Update Strategy Profile
    await this.studentStrategyModel.findOneAndUpdate(
      { studentId },
      {
        target: {
          score: targetScore,
          deadline,
          dailyStudyHours: dailyHours,
          feasibilityScore: feasibilityRatio,
          status,
        },
        lastStrategyUpdate: new Date(),
      },
      { upsert: true, new: true },
    );

    return { status, feasibility: feasibilityRatio, timeAvail, totalCost };
  }

  /**
   * Calculate ROI for knowledge points and decide trade-offs
   */
  async generateStrategicTradeOff(studentId: string): Promise<any[]> {
    const strategy = await this.studentStrategyModel
      .findOne({ studentId })
      .exec();
    if (!strategy) return [];

    const profiles = await this.knowledgeProfileModel
      .find({ studentId })
      .exec();
    const profileMap = new Map(profiles.map((p) => [p.knowledgePointId, p]));
    const patterns = await this.patternModel.find().exec();

    const tradeOffs = [];

    for (const pattern of patterns) {
      const kpId = pattern.coreKnowledgePoints?.[0];
      if (!kpId) continue;

      const profile = profileMap.get(kpId);
      const mastery = profile?.stats?.accuracyRate || 0.1; // Base 0.1 if unknown

      // ROI Formula: (ScoreGain * Freq) / Cost
      const scoreGain = (pattern.averageScoreValue || 5) * (1 - mastery); // Potential gain
      const freq = pattern.examFrequencyWeight || 1;
      const difficulty = pattern.difficultyLevel || 3;
      const cost = Math.max(0.5, difficulty * 2 * (1 - mastery)); // Min cost 0.5 hours

      const roi = (scoreGain * freq) / cost;

      // Determine Strategy based on ROI and Difficulty
      let action = StrategyType.FOCUS;
      if (roi < 1.0) {
        if (difficulty > 4)
          action = StrategyType.GIVE_UP; // Low ROI + Hard = Give Up
        else action = StrategyType.MAINTAIN; // Low ROI + Easy/Mid = Maintain
      }

      // If mastery is high, just Maintain
      if (mastery > 0.85) action = StrategyType.MAINTAIN;

      tradeOffs.push({
        knowledgePointId: kpId,
        patternName: pattern.name,
        roi,
        priority: roi, // Use ROI as priority
        strategy: action,
        estimatedScoreGain: scoreGain,
        cost,
      });
    }

    // Sort by ROI descending
    tradeOffs.sort((a, b) => b.roi - a.roi);

    // Update Strategy Model with these KPs
    strategy.knowledgeStrategies = tradeOffs.map((t) => ({
      knowledgePointId: t.knowledgePointId,
      priority: t.priority,
      strategy: t.strategy,
      estimatedScoreGain: t.estimatedScoreGain,
    }));
    await strategy.save();

    return tradeOffs;
  }

  /**
   * Generate Macro Plan (Week by Week)
   */
  async generateMacroPlan(studentId: string): Promise<any> {
    const strategy = await this.studentStrategyModel
      .findOne({ studentId })
      .exec();
    if (!strategy || !strategy.knowledgeStrategies) return null;

    // Filter FOCUS items
    const focusItems = strategy.knowledgeStrategies.filter(
      (s) => s.strategy === StrategyType.FOCUS,
    );

    // Simple grouping: 3 items per week
    const weeks = [];
    let currentWeek = [];

    focusItems.forEach((item, index) => {
      currentWeek.push(item);
      if (currentWeek.length === 3 || index === focusItems.length - 1) {
        weeks.push({
          weekNumber: weeks.length + 1,
          focusPoints: [...currentWeek],
          status: 'PENDING',
        });
        currentWeek = [];
      }
    });

    return {
      target: strategy.target,
      timeline: weeks,
    };
  }
}
