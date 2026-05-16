import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { LLMConfigService } from './llm-config.service';
import {
  CreateProviderDto,
  UpdateProviderDto,
  CreateTemplateDto,
  UpdateTemplateDto,
  PreviewTemplateDto,
} from './dto/llm-config.dto';

@Controller('llm-config')
export class LLMConfigController {
  constructor(private readonly llmConfigService: LLMConfigService) {}

  // ========== Provider Endpoints ==========

  @Get('providers')
  async getProviders(@Query('active') active?: string) {
    if (active === 'true') {
      return this.llmConfigService.getActiveProviders();
    }
    return this.llmConfigService.getAllProviders();
  }

  @Get('providers/:id')
  async getProvider(@Param('id') id: string) {
    return this.llmConfigService.getProvider(id);
  }

  @Post('providers')
  async createProvider(@Body() dto: CreateProviderDto) {
    return this.llmConfigService.createProvider(dto);
  }

  @Put('providers/:id')
  async updateProvider(
    @Param('id') id: string,
    @Body() dto: UpdateProviderDto,
  ) {
    return this.llmConfigService.updateProvider(id, dto);
  }

  @Delete('providers/:id')
  async deleteProvider(@Param('id') id: string) {
    await this.llmConfigService.deleteProvider(id);
    return { success: true };
  }

  // ========== Template Endpoints ==========

  @Get('templates')
  async getTemplates(@Query('category') category?: string) {
    return this.llmConfigService.getAllTemplates(category);
  }

  @Get('templates/:id')
  async getTemplate(@Param('id') id: string) {
    return this.llmConfigService.getTemplate(id);
  }

  @Post('templates')
  async createTemplate(@Body() dto: CreateTemplateDto) {
    return this.llmConfigService.createTemplate(dto);
  }

  @Put('templates/:id')
  async updateTemplate(
    @Param('id') id: string,
    @Body() dto: UpdateTemplateDto,
  ) {
    return this.llmConfigService.updateTemplate(id, dto);
  }

  @Delete('templates/:id')
  async deleteTemplate(@Param('id') id: string) {
    await this.llmConfigService.deleteTemplate(id);
    return { success: true };
  }

  @Post('templates/:id/preview')
  async previewTemplate(
    @Param('id') id: string,
    @Body() dto: PreviewTemplateDto,
  ) {
    const template = await this.llmConfigService.getTemplate(id);
    const rendered = this.llmConfigService.renderTemplate(
      template.template,
      dto.variables,
    );
    return { rendered };
  }

  @Get('templates/by-id/:templateId')
  async getTemplateById(@Param('templateId') templateId: string) {
    return this.llmConfigService.getTemplateById(templateId);
  }
}
