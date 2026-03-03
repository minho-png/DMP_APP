/**
 * Hybrid LLM Integration Module
 * - Embeddings: Local Ollama (Handled in rag.ts, keeping separation)
 * - Generation: Google Gemini API (Default) or Local Ollama
 * path: src/utils/llm.ts
 */
import { ChatOllama } from "@langchain/ollama";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { HumanMessage, SystemMessage, AIMessage } from "@langchain/core/messages";

export interface LLMConfig {
  provider: 'google' | 'ollama';
  model: string;
  temperature?: number;
  baseUrl?: string; // For Ollama
  apiKey?: string;  // For Google
  numPredict?: number; // For Ollama output length
  maxOutputTokens?: number; // For Google output length
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMResponse {
  content: string;
  error?: string;
}

export function getLLMConfig(): LLMConfig {
  const apiKey = import.meta.env.VITE_GOOGLE_API_KEY;

  if (apiKey) {
    return {
      provider: 'google',
      model: 'gemini-2.5-flash-lite', // Updated to Gemini 2.5 Flash Lite
      temperature: 0.6,
      apiKey: apiKey
    };
  }

  return {
    provider: 'ollama',
    model: 'gemma2:9b',
    temperature: 0.5,
    baseUrl: 'http://127.0.0.1:11434',
    numPredict: 4096,
  };
}

/**
 * Call LLM (Google or Ollama)
 */
export async function callLLM(
  messages: ChatMessage[],
  config?: Partial<LLMConfig>
): Promise<LLMResponse> {
  const defaults = getLLMConfig();

  // Combine defaults and overrides
  let llmConfig = { ...defaults, ...config };

  // If provider is overridden but model is NOT, pick the default model for that provider
  if (config?.provider && !config?.model) {
    if (config.provider === 'ollama') {
      llmConfig.model = 'gemma2:9b';
    } else if (config.provider === 'google') {
      llmConfig.model = 'gemini-2.5-flash-lite';
    }
  }

  try {
    let chat;

    // 1. Convert Messages (Internal format -> LangChain format)
    const langchainMessages = messages.map(msg => {
      switch (msg.role) {
        case 'system':
          return new SystemMessage(msg.content);
        case 'user':
          return new HumanMessage(msg.content);
        case 'assistant':
          return new AIMessage(msg.content);
        default:
          return new HumanMessage(msg.content);
      }
    });

    // 2. Initialize Model based on Provider
    if (llmConfig.provider === 'google') {
      console.log(`🤖 [LLM] Generating response via Google Gemini (${llmConfig.model})...`);
      chat = new ChatGoogleGenerativeAI({
        model: llmConfig.model,
        maxOutputTokens: llmConfig.maxOutputTokens || 8192,
        apiKey: llmConfig.apiKey,
        temperature: llmConfig.temperature,
      });
    } else {
      console.log(`🤖 [LLM] Generating response via Local Ollama (${llmConfig.model}, numPredict: ${llmConfig.numPredict || 2048})...`);
      chat = new ChatOllama({
        baseUrl: llmConfig.baseUrl,
        model: llmConfig.model,
        temperature: llmConfig.temperature,
        numPredict: llmConfig.numPredict || 2048,
      });
    }

    // 3. Call Model
    const response = await chat.invoke(langchainMessages);
    console.log(`✅ [LLM] Response generated via ${llmConfig.provider}.`);

    // 4. Extract content
    const content = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);

    if (!content) {
      return { content: '', error: `No response generated from ${llmConfig.provider}.` };
    }

    return { content };

  } catch (error) {
    console.error(`LLM Error (${llmConfig.provider}):`, error);
    return {
      content: '',
      error: `LLM Error: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
}