import { GoogleGenAI, Type } from '@google/genai';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: (chunk?: string) => void;
}

type GeminiAction = 'dashboard-config' | 'executive-briefing' | 'nl-query';

function resolveServerApiKey(): string {
  return (
    process.env.API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.VITE_GEMINI_API_KEY ||
    process.env.VITE_API_KEY ||
    ''
  ).trim();
}

function extractCleanErrorMessage(err: unknown): string {
  const raw =
    err instanceof Error ? err.message : String(err ?? 'Gemini request failed.');
  try {
    const parsed = JSON.parse(raw);
    const innerMsg = parsed?.error?.message ?? parsed?.message;
    if (typeof innerMsg === 'string' && innerMsg.trim()) {
      return innerMsg.trim();
    }
  } catch {
    // Not JSON
  }
  return raw.trim() || 'Gemini request failed.';
}

async function generateStrictJson(
  ai: GoogleGenAI,
  params: {
    contents: string;
    systemInstruction: string;
    responseSchema: Record<string, unknown>;
  }
) {
  return ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: params.contents,
    config: {
      systemInstruction: params.systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: params.responseSchema,
    },
  });
}

const DASHBOARD_CONFIG_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    dashboardTitle: { type: Type.STRING },
    dashboardSubtitle: { type: Type.STRING },
    kpis: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          column: { type: Type.STRING },
          aggregation: { type: Type.STRING },
          format: { type: Type.STRING },
          subtitle: { type: Type.STRING },
        },
        required: ['label', 'column', 'aggregation', 'format', 'subtitle'],
      },
    },
    trendChart: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        dateColumn: { type: Type.STRING },
        primaryMetricColumn: { type: Type.STRING },
        secondaryMetricColumn: { type: Type.STRING },
      },
      required: [
        'title',
        'dateColumn',
        'primaryMetricColumn',
        'secondaryMetricColumn',
      ],
    },
    categoryBreakdown: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        categoryColumn: { type: Type.STRING },
        metricColumn: { type: Type.STRING },
        aggregation: { type: Type.STRING },
      },
      required: ['title', 'categoryColumn', 'metricColumn', 'aggregation'],
    },
    tableConfig: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        primaryEntityColumn: { type: Type.STRING },
        secondaryEntityColumn: { type: Type.STRING },
        badgeColumn: { type: Type.STRING },
        amountColumn: { type: Type.STRING },
        dateColumn: { type: Type.STRING },
      },
      required: [
        'title',
        'primaryEntityColumn',
        'secondaryEntityColumn',
        'badgeColumn',
        'amountColumn',
        'dateColumn',
      ],
    },
    aiInsights: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'dashboardTitle',
    'dashboardSubtitle',
    'kpis',
    'trendChart',
    'categoryBreakdown',
    'tableConfig',
    'aiInsights',
  ],
};

const EXECUTIVE_BRIEFING_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    headline: { type: Type.STRING },
    insights: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          actionLabel: { type: Type.STRING },
          filterRule: {
            type: Type.OBJECT,
            properties: {
              column: { type: Type.STRING },
              value: { type: Type.STRING },
            },
            required: ['column', 'value'],
          },
        },
        required: ['type', 'title', 'description', 'actionLabel', 'filterRule'],
      },
    },
  },
  required: ['headline', 'insights'],
};

const NL_QUERY_PLAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    intentType: { type: Type.STRING },
    filters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          column: { type: Type.STRING },
          operator: { type: Type.STRING },
          value: { type: Type.STRING },
        },
        required: ['column', 'operator', 'value'],
      },
    },
    metricCalculation: {
      type: Type.OBJECT,
      properties: {
        aggregation: { type: Type.STRING },
        targetColumn: { type: Type.STRING },
        groupByColumn: { type: Type.STRING },
        sortOrder: { type: Type.STRING },
      },
      required: ['aggregation', 'targetColumn', 'groupByColumn', 'sortOrder'],
    },
    explanationTemplate: { type: Type.STRING },
  },
  required: [
    'intentType',
    'filters',
    'metricCalculation',
    'explanationTemplate',
  ],
};

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
    return;
  }

  const apiKey = resolveServerApiKey();
  if (!apiKey) {
    res.status(503).json({
      error: 'Missing API Key',
      code: 'API_KEY_MISSING',
    });
    return;
  }

  const body = (req.body ?? {}) as {
    action?: GeminiAction;
    payload?: Record<string, any>;
  };

  const action = body.action;
  const payload = body.payload ?? {};

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  try {
    if (action === 'dashboard-config') {
      const profile = payload.profile;
      if (
        !profile ||
        !Array.isArray(profile.columns) ||
        typeof profile.rowCount !== 'number'
      ) {
        res.status(400).json({ error: 'Invalid DatasetProfile payload.' });
        return;
      }

      const prompt = [
        'Design a tailored executive SaaS DashboardConfig for the following DatasetProfile.',
        'Rules:',
        '1. Use ONLY exact column names present in profile.columns.',
        '2. Choose 3 distinct, high-value KPIs using valid aggregation ("sum" | "avg" | "count") and format ("currency" | "percent" | "number").',
        '3. If no date column exists in profile.columns, set trendChart.dateColumn and tableConfig.dateColumn to "".',
        '4. For aiInsights, write 3 concise, specific, data-backed executive insights referencing actual column stats or patterns from the profile.',
        '5. Keep dashboardTitle calm and executive.',
        '',
        'DatasetProfile JSON:',
        JSON.stringify(profile),
      ].join('\n');

      const response = await generateStrictJson(ai, {
        contents: prompt,
        systemInstruction:
          'You are a B2B SaaS analytics architect. Return strict JSON matching the requested schema using only exact column names from the provided DatasetProfile.',
        responseSchema: DASHBOARD_CONFIG_SCHEMA,
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty response from Gemini API.' });
        return;
      }

      res.status(200).json({ result: JSON.parse(rawText), source: 'gemini' });
      return;
    }

    if (action === 'executive-briefing') {
      const brief = payload.brief;
      if (
        !brief ||
        typeof brief.datasetName !== 'string' ||
        typeof brief.rowCount !== 'number' ||
        !Array.isArray(brief.columns)
      ) {
        res.status(400).json({ error: 'Invalid StatisticalBrief payload.' });
        return;
      }

      const prompt = [
        'Write an executive briefing based strictly on the verified StatisticalBrief JSON below.',
        'Rules:',
        '1. NEVER invent, estimate, or recalculate any numbers. Quote ONLY exact figures provided in the StatisticalBrief.',
        '2. Produce 1 crisp headline sentence summarizing overall dataset health.',
        '3. Produce 3 insights (type: "opportunity" | "warning" | "trend" | "anomaly"), each with a 3-5 word title and 1-2 sentence description.',
        '4. When an insight focuses on a specific category, status, or risk group, set filterRule.column and filterRule.value to an exact match from brief.filterableColumns and provide a clear actionLabel. For general trend insights, set filterRule.column and filterRule.value to "".',
        '',
        'StatisticalBrief JSON:',
        JSON.stringify(brief),
      ].join('\n');

      const response = await generateStrictJson(ai, {
        contents: prompt,
        systemInstruction:
          'You are an executive SaaS business analyst. Synthesize verified statistical findings into calm, actionable JSON insights without fabricating numbers.',
        responseSchema: EXECUTIVE_BRIEFING_SCHEMA,
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty response from Gemini API.' });
        return;
      }

      res.status(200).json({ result: JSON.parse(rawText), source: 'gemini' });
      return;
    }

    if (action === 'nl-query') {
      const question = payload.question;
      const schemaContext = payload.schemaContext;
      if (
        typeof question !== 'string' ||
        question.trim().length === 0 ||
        question.length > 400 ||
        !schemaContext ||
        !Array.isArray(schemaContext.columns)
      ) {
        res.status(400).json({ error: 'Invalid query request payload.' });
        return;
      }

      const prompt = [
        'Translate the user question into a structured DashboardQueryPlan JSON object.',
        'Rules:',
        '1. Use ONLY exact column names from schemaContext.columns.',
        '2. For categorical columns, match exact values from schemaContext.categoryValues when possible.',
        '3. For numeric filters (e.g., "over $15k" or "above 1000"), output plain numbers without currency symbols or commas and operator "gt" | "gte" | "lt" | "lte". Note: schemaContext.currencySymbol shows the active display currency.',
        '4. If the user asks for top/best/highest/lowest category by a metric, set groupByColumn to that category column, targetColumn to that metric column, aggregation to "sum" (or "count"), and sortOrder to "desc" (or "asc").',
        '5. If the user only asks to filter rows without asking for a total/average/ranking, set metricCalculation.aggregation to "none", targetColumn to "", and groupByColumn to "".',
        '6. When the user asks a general, metadata, or conversational question (e.g., "what is the name of the dataset selected right now?", "what columns are in this file?", "are you real AI?", or general dataset overview questions), set filters to [], set metricCalculation.aggregation to "none", targetColumn to "", groupByColumn to "", set intentType to "answer_question", and populate explanationTemplate with a clear, detailed, helpful 3–5 sentence answer directly referencing schemaContext.datasetName, schemaContext.rowCount, the active columns (names, types, and summary stats), schemaContext.currencySymbol, and schemaContext.sampleInsights.',
        '7. For analytical/filtering queries (when filters is non-empty or aggregation !== "none"), never calculate or invent aggregate numbers in explanationTemplate—let the deterministic engine compute them and describe the query interpretation clearly.',
        '',
        `User Question: "${question.trim()}"`,
        '',
        'Dataset Schema Context:',
        JSON.stringify(schemaContext),
      ].join('\n');

      const response = await generateStrictJson(ai, {
        contents: prompt,
        systemInstruction:
          'You are Gemini AI powering a B2B SaaS analytics dashboard. Return strict JSON matching DashboardQueryPlan using only exact column names from schemaContext. For analytical/filter questions, output structured filters/aggregations without inventing computed totals. For general, metadata, or conversational questions, leave filters empty and aggregation "none" and write a thorough, friendly 3–5 sentence answer in explanationTemplate grounded in the provided Dataset Schema Context.',
        responseSchema: NL_QUERY_PLAN_SCHEMA,
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty response from Gemini API.' });
        return;
      }

      res.status(200).json({ result: JSON.parse(rawText), source: 'gemini' });
      return;
    }

    res.status(400).json({ error: 'Unsupported action parameter.' });
  } catch (err) {
    console.error('[Gemini Service]', err);
    res.status(502).json({ error: extractCleanErrorMessage(err) });
  }
}
