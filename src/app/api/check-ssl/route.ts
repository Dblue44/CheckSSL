import { NextRequest, NextResponse } from "next/server";
import { checkSslTarget } from "@/lib/ssl-checker";
import { parseTargetInput } from "@/lib/url-parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface CheckRequestBody {
  target?: unknown;
  warningDays?: unknown;
  timeoutMs?: unknown;
}

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

function parseOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return undefined;
}

export async function POST(request: NextRequest) {
  let body: CheckRequestBody;
  try {
    body = (await request.json()) as CheckRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Некорректный JSON в теле запроса" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (typeof body.target !== "string" || body.target.trim().length === 0) {
    return NextResponse.json(
      { error: "Укажите домен или URL в поле target" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsedTarget = parseTargetInput(body.target);
  if (!parsedTarget) {
    return NextResponse.json(
      { error: "Некорректный формат URL или доменного имени" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const result = await checkSslTarget(parsedTarget, {
    warningDays: parseOptionalNumber(body.warningDays),
    timeoutMs: parseOptionalNumber(body.timeoutMs),
  });

  return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS });
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawTarget = searchParams.get("target");

  if (!rawTarget || rawTarget.trim().length === 0) {
    return NextResponse.json(
      { error: "Передайте параметр ?target=example.com" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsedTarget = parseTargetInput(rawTarget);
  if (!parsedTarget) {
    return NextResponse.json(
      { error: "Некорректный формат URL или доменного имени" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const result = await checkSslTarget(parsedTarget, {
    warningDays: parseOptionalNumber(searchParams.get("warningDays")),
    timeoutMs: parseOptionalNumber(searchParams.get("timeoutMs")),
  });

  return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS });
}
