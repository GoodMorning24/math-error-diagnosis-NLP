# LLM Configuration Management Guide

## Overview

This guide explains how to configure and manage LLM providers in the zhaokao-exam system. The platform supports multiple AI providers for automated grading with unified configuration management.

## Supported Providers

The system supports the following LLM providers:

1. **OpenAI** - GPT-4o, GPT-4o-mini
2. **Aliyun Qwen** - Qwen models (qwen-long, qwen-max, etc.)
3. **DeepSeek** - DeepSeek-chat, DeepSeek-reasoner
4. **ByteDance Doubao** - Doubao models
5. **BigModel (Zhipu AI)** - GLM models
6. **Google Gemini** - Gemini models

## Configuration Architecture

### Backend Configuration

All LLM configurations are managed through the `llm-config.service.ts`:

- **Location**: `backend/src/modules/llm/llm-config.service.ts`
- **Service**: `LlmConfigService`
- **Controller**: `LlmConfigController`

### Frontend Configuration

Frontend components access LLM configurations through:

- **API Service**: `frontend/src/api/llm.ts`
- **Store**: `frontend/src/stores/llm.ts` (Pinia store for configuration state)

## Environment Setup

### Required Environment Variables

Add these variables to your `backend/.env` file:

```bash
# OpenAI (Optional - for GPT models)
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.openai.com/v1

# Aliyun Qwen (Optional - for Qwen models)
QWEN_API_KEY=sk-...

# DeepSeek (Optional - for DeepSeek models)
DEEPSEEK_API_KEY=sk-...

# ByteDance Doubao (Optional - for Doubao models)
DOUBAO_API_KEY=sk-...

# BigModel/Zhipu AI (Optional - for GLM models)
BIGMODEL_API_KEY=...

# Google Gemini (Optional - for Gemini models)
GEMINI_API_KEY=...
```

### MongoDB Connection

```bash
MONGODB_URI=mongodb://localhost:27017/zhaokao-exam
```

### Redis Configuration (for BullMQ queues)

```bash
REDIS_HOST=localhost
REDIS_PORT=6379
```

## API Endpoints

### Configuration Management

All endpoints are prefixed with `/llm-config`:

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/providers` | List all available providers |
| GET | `/providers/:providerId` | Get specific provider configuration |
| POST | `/providers` | Create new provider configuration |
| PUT | `/providers/:providerId` | Update provider configuration |
| DELETE | `/providers/:providerId` | Delete provider configuration |
| POST | `/providers/:providerId/test` | Test provider API connection |
| GET | `/models` | List all models across providers |
| GET | `/providers/:providerId/models` | List models for specific provider |
| POST | `/validate-config` | Validate configuration before saving |
| GET | `/defaults` | Get default provider and model |
| PUT | `/defaults` | Update default provider and model |

## Default Configuration

### Initial Default Setup

When the system starts, it automatically creates default configurations for enabled providers:

```typescript
// Default providers (in order of preference)
1. OpenAI (if OPENAI_API_KEY is set)
2. Qwen (if QWEN_API_KEY is set)
3. DeepSeek (if DEEPSEEK_API_KEY is set)
4. Doubao (if DOUBAO_API_KEY is set)
5. BigModel (if BIGMODEL_API_KEY is set)
6. Gemini (if GEMINI_API_KEY is set)
```

### Default Provider and Model

- **Default Provider**: First available provider with valid API key
- **Default Model**: Each provider's recommended model:
  - OpenAI: `gpt-4o`
  - Qwen: `qwen-long`
  - DeepSeek: `deepseek-chat`
  - Doubao: `ep-20250520172836-h8jvg` (example)
  - BigModel: `glm-4-flash`
  - Gemini: `gemini-2.0-flash-exp`

## Usage Examples

### Backend Usage

```typescript
import { LlmConfigService } from './modules/llm/llm-config.service';

// Get default configuration
const defaultConfig = await this.llmConfigService.getDefaultConfig();

// Get specific provider
const provider = await this.llmConfigService.getProvider('openai');

// List all providers
const providers = await this.llmConfigService.listProviders();

// Test provider connection
const result = await this.llmConfigService.testProvider('openai');
```

### Frontend Usage

```typescript
import { useLlmStore } from '@/stores/llm';

const llmStore = useLlmStore();

// Fetch all providers
await llmStore.fetchProviders();

// Get default provider
const defaultProvider = llmStore.defaultProvider;

// Update default configuration
await llmStore.updateDefaults({
  defaultProviderId: 'deepseek',
  defaultModel: 'deepseek-reasoner'
});
```

## Configuration Schema

### Provider Configuration Object

```typescript
interface LlmProviderConfig {
  providerId: string;        // Unique ID (e.g., 'openai', 'qwen')
  name: string;              // Display name
  enabled: boolean;          // Is provider active
  apiKey: string;            // API key from environment
  baseUrl?: string;          // Optional custom base URL
  models: LlmModelConfig[];  // Available models
  priority: number;          // Priority order (1-6)
}

interface LlmModelConfig {
  modelId: string;           // Model identifier
  name: string;              // Display name
  description?: string;      // Model description
  capabilities: string[];    // ['grading', 'generation', 'multi-modal']
}
```

## Testing Configuration

### Test API Connection

Use the test endpoint to verify provider configuration:

```bash
# Test OpenAI provider
curl -X POST http://localhost:3001/llm-config/providers/openai/test

# Test DeepSeek provider
curl -X POST http://localhost:3001/llm-config/providers/deepseek/test
```

### Response Format

```json
{
  "success": true,
  "providerId": "openai",
  "message": "API connection successful",
  "details": {
    "latency": 245,
    "model": "gpt-4o"
  }
}
```

## Troubleshooting

### Common Issues

1. **Provider Not Listed**
   - Check if API key is set in `.env`
   - Verify backend is running with fresh environment variables
   - Check backend logs for initialization errors

2. **API Test Fails**
   - Verify API key is valid
   - Check if base URL is correct
   - Ensure network connectivity to API endpoint
   - Check API quota/limits

3. **Configuration Not Persisting**
   - Ensure MongoDB is running: `docker-compose up -d`
   - Check MongoDB connection string in `.env`
   - Verify database permissions

4. **Models Not Showing**
   - Check provider configuration in `llm-config.service.ts`
   - Verify models are defined in `defaultConfigs` object
   - Restart backend after configuration changes

### Debug Mode

Enable debug logging in `.env`:

```bash
LOG_LEVEL=debug
```

Check backend logs for detailed information:

```bash
cd backend
pnpm run start:dev
```

## Migration Notes

### From Environment-Only Configuration

The new system stores configurations in MongoDB while still using environment variables for API keys. To migrate:

1. Start backend with new configuration service
2. Default configurations will auto-create from environment variables
3. Verify providers at `/llm-config/providers`
4. Update defaults if needed

### Custom Configurations

For custom configurations not in defaults:

1. Use POST `/llm-config/providers` to create custom provider
2. Set `enabled: true` and provide API key
3. Test connection with POST `/llm-config/providers/:providerId/test`
4. Set as default if needed with PUT `/llm-config/defaults`

## Security Best Practices

1. **Never commit API keys** to version control
2. **Use environment variables** for all sensitive credentials
3. **Rotate API keys** regularly
4. **Monitor API usage** and costs
5. **Use separate keys** for development and production
6. **Implement rate limiting** for API calls
7. **Log API errors** for security monitoring

## Performance Considerations

1. **Cache provider configurations** to reduce database queries
2. **Use connection pooling** for API requests
3. **Implement retries** with exponential backoff
4. **Monitor API latency** and switch providers if needed
5. **Batch requests** when possible to reduce overhead

## Future Enhancements

Planned features for LLM configuration management:

- [ ] Web UI for configuration management (no code changes needed)
- [ ] API usage analytics and cost tracking
- [ ] Automatic provider switching based on performance
- [ ] Custom model parameters (temperature, max_tokens, etc.)
- [ ] Provider health monitoring and alerts
- [ ] Configuration versioning and rollback
- [ ] Multi-tenancy support with isolated configurations

## Additional Resources

- **API Documentation**: Swagger UI at `http://localhost:3001/api` when backend is running
- **Module Documentation**: `docs/LLM_ARCHITECTURE_REFACTOR.md`
- **Project README**: Main project documentation
- **Environment Setup**: `CLAUDE.md` in project root

## Support

For issues or questions:

1. Check this guide first
2. Review backend logs for error messages
3. Verify environment variables are set correctly
4. Test API connections using test endpoints
5. Check MongoDB and Redis are running
6. Review configuration in database directly if needed

---

**Last Updated**: 2026-01-26

**Version**: 1.0.0

**Maintainer**: Development Team
