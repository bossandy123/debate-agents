import { getDb } from "@/lib/db/client";
import type { AgentProfile, CreateAgentProfileInput, UpdateAgentProfileInput } from "@/lib/models/agent-profile";
import { generateAgentId } from "@/lib/models/agent";

export class AgentProfileRepository {
  /**
   * 创建 Agent Profile
   */
  create(input: CreateAgentProfileInput): AgentProfile {
    const db = getDb();
    const id = generateAgentId();

    db.prepare(
      `INSERT INTO agent_profiles (
        id, name, description, role, model_provider, model_name, 
        api_key, base_url, style_tag, audience_type, capabilities, config
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.name,
      input.description ?? null,
      input.role,
      input.model_provider,
      input.model_name,
      input.api_key ?? null,
      input.base_url ?? null,
      input.style_tag ?? null,
      input.audience_type ?? null,
      input.capabilities ? JSON.stringify(input.capabilities) : null,
      input.config ? JSON.stringify(input.config) : null
    );

    return this.findById(id)!;
  }

  /**
   * 查找所有 Profiles
   */
  findAll(): AgentProfile[] {
    const db = getDb();
    const rows = db.prepare("SELECT * FROM agent_profiles ORDER BY created_at DESC").all() as AgentProfile[];
    
    return rows.map(this.parseProfile);
  }

  /**
   * 根据 ID 查找 Profile
   */
  findById(id: string): AgentProfile | null {
    const db = getDb();
    const row = db.prepare("SELECT * FROM agent_profiles WHERE id = ?").get(id) as AgentProfile | undefined;
    
    return row ? this.parseProfile(row) : null;
  }

  /**
   * 更新 Profile
   */
  update(input: UpdateAgentProfileInput): AgentProfile | null {
    const db = getDb();
    const { id, ...updates } = input;
    
    const sets: string[] = [];
    const params: unknown[] = [];
    
    Object.entries(updates).forEach(([key, value]) => {
      sets.push(`${key} = ?`);
      if (key === 'config' || key === 'capabilities') {
        params.push(value ? JSON.stringify(value) : null);
      } else {
        params.push(value ?? null);
      }
    });
    
    if (sets.length === 0) return this.findById(id);
    
    sets.push("updated_at = datetime('now')");
    params.push(id);
    
    db.prepare(`UPDATE agent_profiles SET ${sets.join(", ")} WHERE id = ?`).run(...params);
    
    return this.findById(id);
  }

  /**
   * 删除 Profile
   */
  delete(id: string): boolean {
    const db = getDb();
    const result = db.prepare("DELETE FROM agent_profiles WHERE id = ?").run(id);
    return result.changes > 0;
  }

  private parseProfile(row: AgentProfile): AgentProfile {
    return {
      ...row,
      config: row.config ? JSON.parse(row.config as unknown as string) : undefined,
      capabilities: row.capabilities ? JSON.parse(row.capabilities as unknown as string) : undefined,
    };
  }
}

export const agentProfileRepository = new AgentProfileRepository();
