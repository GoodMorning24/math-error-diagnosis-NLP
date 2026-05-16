import { Test, TestingModule } from '@nestjs/testing';
import { StudentAnalysisService } from './student-analysis.service';
import { getModelToken } from '@nestjs/mongoose';
import { Student } from './schemas/student.schema';
import { StudentAnswer } from './schemas/student-answer.schema';
import { LLMService } from '../llm/llm.service';

describe('StudentAnalysisService', () => {
  let service: StudentAnalysisService;
  let mockStudentModel: any;
  let mockStudentAnswerModel: any;
  let mockLLMService: any;

  beforeEach(async () => {
    mockStudentModel = {
      findById: jest.fn(),
    };
    mockStudentAnswerModel = {
      find: jest.fn(),
    };
    mockLLMService = {
      execute: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StudentAnalysisService,
        { provide: getModelToken(Student.name), useValue: mockStudentModel },
        {
          provide: getModelToken(StudentAnswer.name),
          useValue: mockStudentAnswerModel,
        },
        { provide: LLMService, useValue: mockLLMService },
      ],
    }).compile();

    service = module.get<StudentAnalysisService>(StudentAnalysisService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
