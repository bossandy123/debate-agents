/**
 * Debater Chain
 * LangChain chain implementation for debater agents
 */

import { createLLM, type LLMConfig } from "@/lib/langchain/config";
import { WebSearchTool } from "@/lib/agents/tools/web-search-tool";
import { HumanMessage, ToolMessage } from "@langchain/core/messages";
import {
  getDebaterPromptByRound,
  formatConversationHistory,
} from "@/lib/agents/prompts/debater-prompts";

/**
 * 提取 LLM 响应的文本内容
 */
function extractContent(response: unknown): string {
  if (typeof response === "string") {
    return response;
  }
  if (typeof response === "object" && response !== null && "content" in response) {
    const content = (response as { content: unknown }).content;
    if (typeof content === "string") {
      return content;
    }
    if (Array.isArray(content)) {
      return content.map((c) => typeof c === "string" ? c : "").join("");
    }
  }
  return String(response);
}

/**
 * 辩手 Chain 输入
 */
export interface DebaterChainInput {
  topic: string;
  pro_definition: string;
  con_definition: string;
  stance: "pro" | "con";
  roundNumber: number;
  maxRounds: number;
  conversationHistory: Array<{
    role: string;
    stance?: string;
    content: string;
  }>;
  llmConfig: LLMConfig;
  styleTag?: string;
  capabilities?: string[];
}

/**
 * 辩手 Chain 输出
 */
export interface DebaterChainOutput {
  content: string;
  stance: string;
  roundNumber: number;
  tokenCount?: number; // Token 数量（估算）
}

/**
 * 创建辩手 Chain
 */
export function createDebaterChain() {
  /**
   * 执行辩手发言
   */
  async function executeDebater(input: DebaterChainInput): Promise<DebaterChainOutput> {
    const {
      topic,
      pro_definition,
      con_definition,
      stance,
      roundNumber,
      maxRounds,
      conversationHistory,
      llmConfig,
      styleTag,
      capabilities,
    } = input;

    // 获取对应轮次的 Prompt Template
    const promptTemplate = getDebaterPromptByRound(
      stance,
      roundNumber,
      maxRounds,
      styleTag
    );

    // 格式化对话历史
    const historyText = formatConversationHistory(conversationHistory);

    // 格式化输入
    const promptValues = {
      topic,
      pro_definition: pro_definition || "（正方未提供立场定义）",
      con_definition: con_definition || "（反方未提供立场定义）",
      current_round: roundNumber,
      max_rounds: maxRounds,
      conversation_history: historyText,
    };

    // 生成完整 Prompt
    const prompt = await promptTemplate.format(promptValues);

    // 检查是否启用搜索工具
    const tools = [];
    if (capabilities?.some(c => c.includes("search"))) {
      tools.push(new WebSearchTool());
    }

    // 创建 LLM
    let llm = createLLM(llmConfig);

    // 如果有 Tools 且 LLM 支持 bindTools
    if (tools.length > 0 && "bindTools" in llm) {
      llm = (llm as any).bindTools(tools);
      
      console.log(`[DebaterChain] 启用工具 (非流式): ${tools.map(t => t.name).join(", ")}`);
      
      const initialResponse = await llm.invoke([["human", prompt]]);
      
      // 检查是否有 tool_calls
      if ("tool_calls" in initialResponse && (initialResponse as any).tool_calls?.length > 0) {
        const toolCalls = (initialResponse as any).tool_calls;
        console.log(`[DebaterChain] 触发工具调用 (非流式): ${toolCalls.length} 个`);
        
        const toolMessages = [];
        for (const toolCall of toolCalls) {
          const tool = tools.find(t => t.name === toolCall.name);
          if (tool) {
            console.log(`[DebaterChain] 执行工具 ${tool.name} 参数: ${JSON.stringify(toolCall.args)}`);
            const toolResult = await tool.invoke(toolCall.args);
            toolMessages.push(new ToolMessage({
              tool_call_id: toolCall.id,
              name: toolCall.name,
              content: toolResult,
            }));
          }
        }
        
        const messages = [
          new HumanMessage(prompt),
          initialResponse,
          ...toolMessages
        ];
        
        const finalResponse = await llm.invoke(messages);
        const content = extractContent(finalResponse);
        
        return {
          content,
          stance,
          roundNumber,
        };
      } else {
        const content = extractContent(initialResponse);
        return {
          content,
          stance,
          roundNumber,
        };
      }
    }

    // 默认执行
    const response = await llm.invoke(prompt);
    const content = extractContent(response);

    return {
      content: content as string,
      stance,
      roundNumber,
    };
  }

  return {
    execute: executeDebater,
  };
}

/**
 * 创建流式辩手 Chain
 */
export function createStreamingDebaterChain() {
  /**
   * 执行流式辩手发言
   */
  async function* streamDebater(
    input: DebaterChainInput,
    onToken?: (token: string) => void
  ): AsyncGenerator<DebaterChainOutput> {
    const {
      topic,
      pro_definition,
      con_definition,
      stance,
      roundNumber,
      maxRounds,
      conversationHistory,
      llmConfig,
      styleTag,
      capabilities,
    } = input;

    // 获取对应轮次的 Prompt Template
    const promptTemplate = getDebaterPromptByRound(
      stance,
      roundNumber,
      maxRounds,
      styleTag
    );

    // 格式化对话历史
    const historyText = formatConversationHistory(conversationHistory);

    // 格式化输入
    const promptValues = {
      topic,
      pro_definition: pro_definition || "（正方未提供立场定义）",
      con_definition: con_definition || "（反方未提供立场定义）",
      current_round: roundNumber,
      max_rounds: maxRounds,
      conversation_history: historyText,
    };

    // 生成完整 Prompt
    const prompt = await promptTemplate.format(promptValues);

    // 检查是否启用搜索工具
    const tools = [];
    if (capabilities?.some(c => c.includes("search"))) {
      tools.push(new WebSearchTool());
    }

    // 创建流式 LLM
    let llm = createLLM({ ...llmConfig, streaming: true });
    
    // 如果有 Tools 且 LLM 支持 bindTools
    if (tools.length > 0 && "bindTools" in llm) {
      llm = (llm as any).bindTools(tools);
      
      console.log(`[DebaterChain] 启用工具: ${tools.map(t => t.name).join(", ")}`);
      
      // 使用 invoke 获取初步决策 (为了简化 Tool Call 处理)
      const initialResponse = await llm.invoke([["human", prompt]]);
      
      // 检查是否有 tool_calls
      if ("tool_calls" in initialResponse && (initialResponse as any).tool_calls?.length > 0) {
        const toolCalls = (initialResponse as any).tool_calls;
        console.log(`[DebaterChain] 触发工具调用: ${toolCalls.length} 个`);
        
        // 执行工具
        const toolMessages = [];
        for (const toolCall of toolCalls) {
          const tool = tools.find(t => t.name === toolCall.name);
          if (tool) {
            console.log(`[DebaterChain] 执行工具 ${tool.name} 参数: ${JSON.stringify(toolCall.args)}`);
            // 通知前端正在搜索 (可选，通过 onToken 发送特殊标记，这里暂不实现)
            if (onToken) onToken(`\n[正在搜索: ${JSON.stringify(toolCall.args)}...]\n`);
            
            const toolResult = await tool.invoke(toolCall.args);
            toolMessages.push(new ToolMessage({
              tool_call_id: toolCall.id,
              name: toolCall.name,
              content: toolResult,
            }));
          }
        }
        
        // 构建新的消息列表进行最终生成
        const messages = [
          new HumanMessage(prompt),
          initialResponse,
          ...toolMessages
        ];
        
        // 流式生成最终回答
        const stream = await llm.stream(messages);
        let fullContent = "";
        let tokenCount = 0;
        
        for await (const chunk of stream) {
          const token = extractContent(chunk);
          if (token) {
            fullContent += token;
            tokenCount++;
            if (onToken) onToken(token);
          }
        }
        
        console.log(`[DebaterChain] 工具调用后流式完成`);
        
        yield {
          content: fullContent,
          stance,
          roundNumber,
          tokenCount,
        };
        return;
      } else {
        // 没有触发工具，直接输出 initialResponse 的内容
        // 注意：initialResponse 已经是完整的回复，无法流式传输
        // 为了保持流式体验，我们可以模拟流式，或者直接 yield
        const content = extractContent(initialResponse);
        if (onToken) onToken(content);
        
        yield {
          content,
          stance,
          roundNumber,
          tokenCount: content.length, // 粗略估计
        };
        return;
      }
    }

    console.log(`[DebaterChain] 开始流式调用: model=${llmConfig.model}, provider=${llmConfig.provider}, baseURL=${llmConfig.baseURL || 'default'}`);

    let fullContent = "";
    let tokenCount = 0;
    const stream = await llm.stream([["human", prompt]]);

    for await (const chunk of stream) {
      // 处理不同类型的 chunk
      let token = "";
      if (typeof chunk === "string") {
        token = chunk;
      } else if (chunk.content) {
        if (typeof chunk.content === "string") {
          token = chunk.content;
        } else if (Array.isArray(chunk.content) && chunk.content.length > 0) {
          // 处理复杂内容类型
          const firstContent = chunk.content[0];
          if (typeof firstContent === "string") {
            token = firstContent;
          } else if (firstContent && typeof firstContent === "object" && "text" in firstContent) {
            token = (firstContent as { text: string }).text;
          }
        }
      }

      // 只处理非空 token
      if (token) {
        fullContent += token;
        tokenCount++;
        if (onToken) {
          onToken(token);
        }
      }
    }

    console.log(`[DebaterChain] 流式完成, tokenCount=${tokenCount}, contentLength=${fullContent.length}`);

    yield {
      content: fullContent,
      stance,
      roundNumber,
      tokenCount,
    };
  }

  return {
    stream: streamDebater,
  };
}

/**
 * 默认导出 - 非流式 Chain
 */
export default createDebaterChain();
