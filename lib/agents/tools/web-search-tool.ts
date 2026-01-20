import { Tool } from "@langchain/core/tools";

/**
 * Search Tool Interface
 */
export interface SearchResult {
  title: string;
  url: string;
  content: string;
}

/**
 * Basic Web Search Tool
 * Uses Tavily API if available, otherwise returns mock results
 */
export class WebSearchTool extends Tool {
  name = "web_search";
  description = "Search the web for current information. Useful for getting up-to-date facts, news, and data.";

  private apiKey?: string;

  constructor(apiKey?: string) {
    super();
    this.apiKey = apiKey || process.env.TAVILY_API_KEY;
  }

  async _call(query: string): Promise<string> {
    try {
      if (!this.apiKey) {
        console.warn("WebSearchTool: No API key provided, returning mock results.");
        return this.mockSearch(query);
      }

      // Implementation for Tavily API
      const response = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          api_key: this.apiKey,
          query,
          search_depth: "basic",
          include_answer: true,
          max_results: 3,
        }),
      });

      if (!response.ok) {
        throw new Error(`Search failed: ${response.statusText}`);
      }

      const data = await response.json();
      
      // If Tavily returns a direct answer, use it
      if (data.answer) {
        return `Answer: ${data.answer}\n\nSources:\n${data.results.map((r: any) => `- ${r.title} (${r.url})`).join("\n")}`;
      }

      // Otherwise format results
      return data.results
        .map((r: any) => `Title: ${r.title}\nURL: ${r.url}\nContent: ${r.content}\n`)
        .join("\n---\n");

    } catch (error) {
      console.error("WebSearchTool error:", error);
      return `Search failed for query "${query}". Error: ${(error as Error).message}`;
    }
  }

  private mockSearch(query: string): string {
    return `[Mock Search Result for "${query}"]
    
    1. Result A for ${query}
    URL: https://example.com/a
    Content: This is a simulated search result containing information about ${query}. In a real environment, this would be actual content from the web.

    2. Result B for ${query}
    URL: https://example.com/b
    Content: Another perspective on ${query} found on the web.
    
    (Note: To enable real search, please configure TAVILY_API_KEY)`;
  }
}
