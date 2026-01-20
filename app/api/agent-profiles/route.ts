import { NextRequest, NextResponse } from "next/server";
import { agentProfileRepository } from "@/lib/repositories/agent-profile.repository";
import type { CreateAgentProfileInput } from "@/lib/models/agent-profile";
import logger from "@/lib/utils/logger";

export const runtime = "nodejs";

/**
 * GET /api/agent-profiles - 获取所有 Agent Profiles
 */
export async function GET() {
  try {
    const profiles = agentProfileRepository.findAll();
    return NextResponse.json({ profiles });
  } catch (error) {
    logger.error("获取 Agent Profiles 失败", error instanceof Error ? error : undefined);
    return NextResponse.json(
      {
        error: "获取 Agent Profiles 失败",
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/agent-profiles - 创建 Agent Profile
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // 简单验证
    if (!body.name || !body.role || !body.model_provider || !body.model_name) {
      return NextResponse.json(
        { error: "缺少必要字段: name, role, model_provider, model_name" },
        { status: 400 }
      );
    }

    const input: CreateAgentProfileInput = {
      name: body.name,
      description: body.description,
      role: body.role,
      model_provider: body.model_provider,
      model_name: body.model_name,
      api_key: body.api_key,
      base_url: body.base_url,
      style_tag: body.style_tag,
      audience_type: body.audience_type,
      capabilities: body.capabilities,
      config: body.config,
    };

    const profile = agentProfileRepository.create(input);

    return NextResponse.json({ profile }, { status: 201 });
  } catch (error) {
    logger.error("创建 Agent Profile 失败", error instanceof Error ? error : undefined);
    return NextResponse.json(
      {
        error: "创建 Agent Profile 失败",
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
