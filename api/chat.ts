import { GoogleGenAI } from "@google/genai";
import type { IncomingMessage, ServerResponse } from "node:http";

export interface ChatHistoryItem {
  role: "user" | "model";
  text: string;
}

export interface ChatHandlerResult {
  status: number;
  body: { reply: string } | { error: string };
}

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status?(statusCode: number): VercelResponse;
  json?(data: unknown): void;
}

const MAX_MESSAGE_LENGTH = 500;
const MAX_HISTORY_ITEMS = 6;
const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";

const SYSTEM_INSTRUCTION = `너는 이 웹앱 사이트(TOOTH HERO)의 안내 챗봇이다.
- 사용자 질문에 답한다.
- 답변은 Gemini API 모델을 연결하여 본 사이트에 게재된 내용의 범위와 사용자 질문 의도를 파악 후 답변한다.
- 한국어 3~5문장 이내로 친절하게 답한다.
- 마크다운 기호(**, #, - 목록 등)는 사용하지 말고, 줄바꿈을 살린 자연스러운 일반 텍스트로만 답변한다.
- 본 사이트에 게재된 범위를 벗어나는 질문(예: 구체적인 도입 비용, 실제 치과 예약, 개인 의학적 진단/처방, 논문 원문 서지 정보 등)에는 사이트에 없는 정보임을 솔직하고 부드럽게 안내하고, 사이트 내 관련 정보나 페이지 하단의 '도입 문의하기' 버튼, 발표 전 논문 원문 확인 안내 등을 연결해 준다.

[본 사이트(TOOTH HERO)에 게재된 내용]
1. 서비스 개요
- 서비스명: TOOTH HERO · 충치균을 물리치는 VR 치과 히어로 (POC 시안 · 학습용 프로토타입)
- 대상과 목적: 발달장애 청소년을 위한 VR 치과 서비스로, 진료를 미리 연습하고 진료 중에는 지금 하는 일을 애니메이션으로 보여 주며 집에서는 매일 양치 습관을 만들어 준다.

2. 왜 필요할까요 (문제점)
- 입안 감각이 예민하고 집에서 양치 습관을 만들기 어려워 발달장애 청소년의 충치는 일반인의 2배다.
- 전신 마취 대기 기간은 28주 이상(28주+)이다.
- 위생 천으로 눈을 가리면 낯선 감각이 커져 진료 저항이 발생한다.
- 청소년: 칫솔과 기구가 낯설고, 위생 천으로 눈을 가리면 더 무섭다.
- 병원: 진료 거부로 시간이 늘고, 많은 환자를 받기 어렵고 인력이 지친다.
- 보호자: 마취 비용이 부담이고, 거부하는 아이를 보며 죄책감을 느낀다.

3. 충치균 사냥, 8장면 이야기 (병원 4장면 + 집 4장면, 실제 VR에서는 시선과 손으로 작동하며 웹에서는 충치균을 눌러 터뜨려 볼 수 있음)
- 병원에서 (1~4장면):
  1장면 '사전 체험': 진료 전에 폰으로 3D 치과 방문 애니메이션을 미리 보며 낯선 공간과 소리에 익숙해진다.
  2장면 'VR 치료 시작': VR을 쓰면 천장 TV 대신 입안 속 모험이 시작되어 숨은 충치균을 찾는다.
  3장면 '마취 안심 연출': 마취는 차가운 '쿨링 수면 보호막'이 감싸는 장면으로 보여 주어 무섭지 않게 숫자(15초 등)를 세며 기다린다.
  4장면 '드릴 제거 연출': 드릴 소리는 '클리닝 빔'으로 바뀌어 지금 하는 치료를 충치균이 비눗방울처럼 팡팡 터지는 장면으로 보여 준다.
- 집에서 양치 (5~8장면):
  5장면 '양치 가이드 시작': 거울 앞에서 VR을 쓰고 3분 타이머(03:00)를 시작하며 좌우 화살표가 닦을 방향을 알려 준다.
  6장면 '양치 유도 경고': 양치할 시간이 되면 충치균이 나타나 혼내지 않고 "양치가 필요해요!"라고 알려 준다.
  7장면 '순서별 양치': 화면 화살표를 따라 순서대로 닦고 풍성한 거품이 충치균을 씻어낸다.
  8장면 '완료와 보상': 끝까지 닦으면 반짝이는 치아와 완료 스탬프로 칭찬받고 다음 양치를 기다리게 된다.

4. 우리의 목표 (TOOTH HERO가 만들 변화)
- 기존 TV 모니터보다 VR을 쓰면 경도 지적장애 아동이 치료를 끝까지 마친 비율이 약 2배 높았고, 치과 불안도 유의미하게 줄었다. (사이트의 막대 그래프는 비율 시안이며, 구체적 수치와 출처는 발표 전 논문 원문 확인 필요)
- 치료를 끝까지 마쳐요: 미리 연습하고 지금 하는 일을 알면 거부와 저항이 줄어든다.
- 대기와 부담을 줄여요: 진료 지체와 전신 마취 대기, 병원과 보호자의 부담을 함께 덜어 준다.
- 양치 습관을 만들어요: 집에서 매일 3분, 순서대로 닦고 스탬프로 보상받는다.

5. 도입 문의
- 페이지 하단 '도입 문의하기' 버튼을 누르면 POC 시안 문의 접수 안내가 표시된다.`;

function parseBody(rawBody: unknown): Record<string, unknown> {
  if (typeof rawBody === "string") {
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  if (rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)) {
    return rawBody as Record<string, unknown>;
  }
  return {};
}

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== "object") {
    return false;
  }
  const record = err as Record<string, unknown>;
  if (record.status === 429 || record.code === 429) {
    return true;
  }
  const message = typeof record.message === "string" ? record.message : "";
  return (
    message.includes("429") ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.toLowerCase().includes("rate limit")
  );
}

export async function handleChatRequest(
  rawBody: unknown,
): Promise<ChatHandlerResult> {
  const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey) {
    return {
      status: 500,
      body: {
        error: "챗봇 서비스 설정이 아직 완료되지 않았어요. 잠시 후 다시 시도해 주세요.",
      },
    };
  }

  const body = parseBody(rawBody);
  const rawMessage = typeof body.message === "string" ? body.message : "";
  const message = rawMessage.trim();

  if (!message) {
    return {
      status: 400,
      body: { error: "질문을 입력해 주세요." },
    };
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return {
      status: 400,
      body: { error: "메시지는 500자 이내로 입력해 주세요." },
    };
  }

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const sanitizedHistory: ChatHistoryItem[] = rawHistory
    .filter((item): item is Record<string, unknown> => {
      if (!item || typeof item !== "object") return false;
      const role = (item as Record<string, unknown>).role;
      const text = (item as Record<string, unknown>).text;
      return (
        (role === "user" || role === "model") &&
        typeof text === "string" &&
        text.trim().length > 0
      );
    })
    .slice(-MAX_HISTORY_ITEMS)
    .map((item) => ({
      role: item.role as "user" | "model",
      text: String(item.text).trim().slice(0, MAX_MESSAGE_LENGTH),
    }));

  const model = (process.env.GEMINI_MODEL ?? "").trim() || DEFAULT_GEMINI_MODEL;

  const contents = [
    ...sanitizedHistory.map((item) => ({
      role: item.role,
      parts: [{ text: item.text }],
    })),
    {
      role: "user" as const,
      parts: [{ text: message }],
    },
  ];

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
      },
    });

    const reply = (response.text ?? "").trim();
    if (!reply) {
      return {
        status: 502,
        body: {
          error: "답변을 생성하지 못했어요. 잠시 후 다시 시도해 주세요.",
        },
      };
    }

    return {
      status: 200,
      body: { reply },
    };
  } catch (err) {
    console.error("[api/chat] Gemini request failed");
    if (isRateLimitError(err)) {
      return {
        status: 429,
        body: { error: "잠시 후 다시 시도해 주세요" },
      };
    }
    return {
      status: 500,
      body: {
        error: "죄송해요. 지금 답변을 드리기 어려워요. 잠시 후 다시 시도해 주세요.",
      },
    };
  }
}

async function readJsonBody(req: VercelRequest): Promise<unknown> {
  if (req.body !== undefined) {
    return req.body;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  if (chunks.length === 0) {
    return {};
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sendJson(
  res: VercelResponse,
  statusCode: number,
  payload: unknown,
): void {
  if (typeof res.status === "function") {
    const nextRes = res.status(statusCode);
    if (typeof nextRes.json === "function") {
      nextRes.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendJson(res, 405, { error: "허용되지 않은 요청 방식이에요." });
    return;
  }

  const body = await readJsonBody(req);
  const result = await handleChatRequest(body);
  sendJson(res, result.status, result.body);
}
