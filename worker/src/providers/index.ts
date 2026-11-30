// Picks the provider from LLM_PROVIDER. The client can never choose it.
import { configError, type Config } from '../config';
import { createAnthropicProvider } from './anthropic';
import { createGeminiProvider } from './gemini';
import type { LlmProvider } from './types';

export function createProvider(config: Config): LlmProvider {
  if (config.provider === 'anthropic') {
    if (config.anthropicApiKey === '') throw configError('ANTHROPIC_API_KEY is not set');
    if (config.anthropicModel === '') throw configError('ANTHROPIC_MODEL is not set');
    return createAnthropicProvider(config.anthropicApiKey, config.anthropicModel);
  }
  if (config.geminiApiKey === '') throw configError('GEMINI_API_KEY is not set');
  if (config.geminiModels.length === 0) throw configError('GEMINI_MODELS is empty');
  return createGeminiProvider({
    apiKey: config.geminiApiKey,
    models: config.geminiModels,
    thinkingLevel: config.geminiThinkingLevel,
  });
}
