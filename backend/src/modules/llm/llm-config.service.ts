// backend/src/modules/llm/llm-config.service.ts
import {
  Injectable,
  NotFoundException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  LLMProviderConfig,
  LLMProviderConfigDocument,
} from './schemas/llm-provider-config.schema';
import {
  PromptTemplate,
  PromptTemplateDocument,
} from './schemas/llm-prompt-template.schema';
import {
  CreateProviderDto,
  UpdateProviderDto,
  CreateTemplateDto,
  UpdateTemplateDto,
} from './dto/llm-config.dto';
@Injectable()
export class LLMConfigService implements OnModuleInit {
  private readonly logger = new Logger(LLMConfigService.name);
  private useDatabase = true; // Toggle for backward compatibility
  private templateCache = new Map<string, PromptTemplate>();
  private providerCache = new Map<string, LLMProviderConfig>();

  constructor(
    @InjectModel(LLMProviderConfig.name)
    private providerModel: Model<LLMProviderConfigDocument>,
    @InjectModel(PromptTemplate.name)
    private templateModel: Model<PromptTemplateDocument>,
  ) {
    // Constructor is synchronous - initialization moved to onModuleInit
  }

  async onModuleInit() {
    await this.initializeCache();
  }

  private async initializeCache() {
    try {
      const templates = await this.templateModel.find().exec();
      for (const template of templates) {
        this.templateCache.set(template.templateId, template);
      }

      const providers = await this.providerModel.find().exec();
      for (const provider of providers) {
        this.providerCache.set(provider._id.toString(), provider);
      }

      this.logger.log(
        `Cache initialized: ${this.templateCache.size} templates, ${this.providerCache.size} providers`,
      );
    } catch (error) {
      this.logger.warn(
        `Failed to initialize cache: ${error.message}, falling back to static config`,
      );
    }
  }

  // ========== Provider Management ==========

  async createProvider(dto: CreateProviderDto): Promise<LLMProviderConfig> {
    const created = new this.providerModel(dto);
    const saved = await created.save();
    this.providerCache.set(saved._id.toString(), saved);
    return saved;
  }

  async updateProvider(
    id: string,
    dto: UpdateProviderDto,
  ): Promise<LLMProviderConfig> {
    const updated = await this.providerModel
      .findByIdAndUpdate(id, dto, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException(`Provider ${id} not found`);
    }
    this.providerCache.set(id, updated);
    return updated;
  }

  async getProvider(id: string): Promise<LLMProviderConfig> {
    const cached = this.providerCache.get(id);
    if (cached) return cached;

    const provider = await this.providerModel.findById(id).exec();
    if (!provider) {
      throw new NotFoundException(`Provider ${id} not found`);
    }
    this.providerCache.set(id, provider);
    return provider;
  }

  async getAllProviders(): Promise<LLMProviderConfig[]> {
    return this.providerModel.find().sort({ createdAt: -1 }).exec();
  }

  async getActiveProviders(): Promise<LLMProviderConfig[]> {
    return this.providerModel.find({ isActive: true }).exec();
  }

  async deleteProvider(id: string): Promise<void> {
    await this.providerModel.findByIdAndDelete(id).exec();
    this.providerCache.delete(id);
  }

  // ========== Template Management ==========

  async createTemplate(dto: CreateTemplateDto): Promise<PromptTemplate> {
    const created = new this.templateModel(dto);
    const saved = await created.save();
    this.templateCache.set(saved.templateId, saved);
    return saved;
  }

  async updateTemplate(
    id: string,
    dto: UpdateTemplateDto,
  ): Promise<PromptTemplate> {
    const updated = await this.templateModel
      .findByIdAndUpdate(id, dto, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException(`Template ${id} not found`);
    }
    this.templateCache.set(updated.templateId, updated);
    return updated;
  }

  async getTemplate(id: string): Promise<PromptTemplate> {
    return this.templateModel.findById(id).exec();
  }

  async getTemplateById(templateId: string): Promise<PromptTemplate> {
    const cached = this.templateCache.get(templateId);
    if (cached) return cached;

    const template = await this.templateModel.findOne({ templateId }).exec();
    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }
    this.templateCache.set(templateId, template);
    return template;
  }

  async getAllTemplates(category?: string): Promise<PromptTemplate[]> {
    const filter = category ? { category } : {};
    return this.templateModel.find(filter).sort({ templateId: 1 }).exec();
  }

  async getActiveTemplates(category?: string): Promise<PromptTemplate[]> {
    const filter: any = { isActive: true };
    if (category) {
      filter.category = category;
    }
    return this.templateModel.find(filter).sort({ templateId: 1 }).exec();
  }

  async deleteTemplate(id: string): Promise<void> {
    const template = await this.templateModel.findById(id).exec();
    if (template) {
      this.templateCache.delete(template.templateId);
    }
    await this.templateModel.findByIdAndDelete(id).exec();
  }

  // ========== Runtime Methods ==========

  async getTemplateContent(templateId: string): Promise<string> {
    const template = await this.getTemplateById(templateId);
    return template.template;
  }

  async getActiveProviderByName(
    providerName: string,
  ): Promise<LLMProviderConfig | null> {
    const provider = await this.providerModel
      .findOne({
        provider: providerName,
        isActive: true,
      })
      .exec();
    return provider;
  }

  renderTemplate(template: string, variables: Record<string, any>): string {
    let rendered = template;
    for (const [key, value] of Object.entries(variables)) {
      const placeholder = new RegExp(`{{${key}}}`, 'g');
      const strValue =
        typeof value === 'object'
          ? JSON.stringify(value, null, 2)
          : String(value);
      rendered = rendered.replace(placeholder, strValue);
    }
    return rendered;
  }

  async renderTemplateById(
    templateId: string,
    variables: Record<string, any>,
  ): Promise<string> {
    const template = await this.getTemplateContent(templateId);
    return this.renderTemplate(template, variables);
  }

  // Alias for consistency with LLMService naming
  async getRenderedTemplate(
    templateId: string,
    variables: Record<string, any>,
  ): Promise<string> {
    return this.renderTemplateById(templateId, variables);
  }
}
