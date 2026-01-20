/**
 * Agent Profile Model
 * Represents a reusable agent configuration template
 */
import { AgentRole, ModelProvider, StyleTag, AudienceType } from "./agent";

export interface AgentProfile {
  id: string; // UUID
  name: string; // Display name
  description?: string;
  role: AgentRole; // Default role
  model_provider: ModelProvider;
  model_name: string;
  api_key?: string;
  base_url?: string;
  style_tag?: StyleTag;
  audience_type?: AudienceType;
  capabilities?: string[]; // e.g., ["search", "calculator"]
  config?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CreateAgentProfileInput {
  name: string;
  description?: string;
  role: AgentRole;
  model_provider: ModelProvider;
  model_name: string;
  api_key?: string;
  base_url?: string;
  style_tag?: StyleTag;
  audience_type?: AudienceType;
  capabilities?: string[];
  config?: Record<string, unknown>;
}

export interface UpdateAgentProfileInput extends Partial<CreateAgentProfileInput> {
  id: string;
}
