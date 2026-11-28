import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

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
    dashboardTitle: {
      type: Type.STRING,
      description:
        'Concise, executive 1-3 word page title tailored to the dataset (e.g., "Overview", "Store Sales", "Subscription Health").',
    },
    dashboardSubtitle: {
      type: Type.STRING,
      description:
        'Calm 1-line executive subtitle describing the key metrics and activity in this dataset.',
    },
    kpis: {
      type: Type.ARRAY,
      description: 'Exactly 3 KPI summary card definitions.',
      items: {
        type: Type.OBJECT,
        properties: {
          label: {
            type: Type.STRING,
            description: 'Clear KPI card title (e.g., "Total Revenue", "Average Order Value").',
          },
          column: {
            type: Type.STRING,
            description: 'Exact column name from the DatasetProfile.',
          },
          aggregation: {
            type: Type.STRING,
            description: 'One of: "sum", "avg", "count".',
          },
          format: {
            type: Type.STRING,
            description: 'One of: "currency", "percent", "number".',
          },
          subtitle: {
            type: Type.STRING,
            description: 'Short period or scope subtitle (e.g., "Across 24 deals", "Latest period average").',
          },
        },
        required: ['label', 'column', 'aggregation', 'format', 'subtitle'],
      },
    },
    trendChart: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        dateColumn: {
          type: Type.STRING,
          description: 'Exact date column name, or empty string "" if none exists.',
        },
        primaryMetricColumn: { type: Type.STRING },
        secondaryMetricColumn: {
          type: Type.STRING,
          description: 'Secondary metric column name or empty string "" if only one metric exists.',
        },
      },
      required: ['title', 'dateColumn', 'primaryMetricColumn', 'secondaryMetricColumn'],
    },
    categoryBreakdown: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        categoryColumn: { type: Type.STRING },
        metricColumn: { type: Type.STRING },
        aggregation: {
          type: Type.STRING,
          description: 'One of: "sum", "count".',
        },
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
      description: 'Exactly 3 concise, data-backed executive insights grounded in the stats and sample rows.',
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
    headline: {
      type: Type.STRING,
      description:
        'One crisp 1-sentence executive takeaway summarizing the health of the dataset using verified numbers.',
    },
    insights: {
      type: Type.ARRAY,
      description: 'Array of 3 structured insight cards grounded in the StatisticalBrief.',
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            description: 'One of: "opportunity", "warning", "trend", "anomaly".',
          },
          title: {
            type: Type.STRING,
            description: 'Short 3-5 word title (e.g., "High Pending Revenue Exposure").',
          },
          description: {
            type: Type.STRING,
            description:
              '1-2 concise sentences referencing exact verified numbers from the StatisticalBrief.',
          },
          actionLabel: {
            type: Type.STRING,
            description:
              'Short button label (e.g., "Filter Pending Deals", "View Top Category") or empty string "" if no filter applies.',
          },
          filterRule: {
            type: Type.OBJECT,
            description:
              'Filter rule using exact column and value from StatisticalBrief.filterableColumns, or empty strings if general trend.',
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
    intentType: {
      type: Type.STRING,
      description: 'One of: "filter_dashboard", "answer_question", "both".',
    },
    filters: {
      type: Type.ARRAY,
      description: 'Structured row filter rules using ONLY exact column names from the schema.',
      items: {
        type: Type.OBJECT,
        properties: {
          column: { type: Type.STRING },
          operator: {
            type: Type.STRING,
            description:
              'One of: "equals", "contains", "gt", "lt", "gte", "lte", "not_equals".',
          },
          value: {
            type: Type.STRING,
            description:
              'String or numeric value (plain number string without $ or % when comparing numeric metric columns).',
          },
        },
        required: ['column', 'operator', 'value'],
      },
    },
    metricCalculation: {
      type: Type.OBJECT,
      properties: {
        aggregation: {
          type: Type.STRING,
          description: 'One of: "sum", "avg", "count", "max", "min", "none".',
        },
        targetColumn: {
          type: Type.STRING,
          description: 'Exact numeric column name for calculation, or "" if none/count.',
        },
        groupByColumn: {
          type: Type.STRING,
          description:
            'Exact category column name when ranking or grouping (e.g. "Channel", "Region"), or "" if not grouped.',
        },
        sortOrder: {
          type: Type.STRING,
          description: 'One of: "desc", "asc".',
        },
      },
      required: ['aggregation', 'targetColumn', 'groupByColumn', 'sortOrder'],
    },
    explanationTemplate: {
      type: Type.STRING,
      description:
        'Short human-readable sentence explaining how the query was interpreted (without inventing result numbers).',
    },
  },
  required: ['intentType', 'filters', 'metricCalculation', 'explanationTemplate'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/dashboard-config', async (req, res) => {
    const profile = req.body?.profile;
    if (
      !profile ||
      !Array.isArray(profile.columns) ||
      typeof profile.rowCount !== 'number'
    ) {
      res.status(400).json({ error: 'Invalid DatasetProfile payload.' });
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

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = [
        'Design a tailored executive SaaS DashboardConfig for the following DatasetProfile.',
        'Rules:',
        '1. Use ONLY exact column names present in profile.columns.',
        '2. Choose 3 distinct, high-value KPIs using valid aggregation ("sum" | "avg" | "count") and format ("currency" | "percent" | "number").',
        '3. If no date column exists in profile.columns, set trendChart.dateColumn and tableConfig.dateColumn to "".',
        '4. For aiInsights, write 3 concise, specific, data-backed executive insights referencing actual column stats or patterns from the profile.',
        '5. Keep dashboardTitle calm and executive (e.g., "Client Revenue Overview", "Store Sales Overview", "Subscription Overview").',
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

      const config = JSON.parse(rawText);
      res.json({ config, source: 'gemini' });
    } catch (err) {
      console.error('[Gemini Service]', err);
      res.status(502).json({ error: extractCleanErrorMessage(err) });
    }
  });

  app.post('/api/executive-briefing', async (req, res) => {
    const brief = req.body?.brief;
    if (
      !brief ||
      typeof brief.datasetName !== 'string' ||
      typeof brief.rowCount !== 'number' ||
      !Array.isArray(brief.columns)
    ) {
      res.status(400).json({ error: 'Invalid StatisticalBrief payload.' });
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

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = [
        'Write an executive briefing based strictly on the verified StatisticalBrief JSON below.',
        'Rules:',
        '1. NEVER invent, estimate, or recalculate any numbers. Quote ONLY exact figures provided in the StatisticalBrief.',
        '2. Produce 1 crisp headline sentence summarizing overall dataset health.',
        '3. Produce 3 insights (type: "opportunity" | "warning" | "trend" | "anomaly"), each with a 3-5 word title and 1-2 sentence description.',
        '4. When an insight focuses on a specific category, status, or risk group, set filterRule.column and filterRule.value to an exact match from brief.filterableColumns and provide a clear actionLabel (e.g., "Filter Pending Deals"). For general trend insights, set filterRule.column and filterRule.value to "".',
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

      const briefing = JSON.parse(rawText);
      res.json({ briefing, source: 'gemini' });
    } catch (err) {
      console.error('[Gemini Service]', err);
      res.status(502).json({ error: extractCleanErrorMessage(err) });
    }
  });

  app.post('/api/nl-query', async (req, res) => {
    const question = req.body?.question;
    const schemaContext = req.body?.schemaContext;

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

    const apiKey = resolveServerApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'Missing API Key',
        code: 'API_KEY_MISSING',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = [
        'Translate the user question into a structured DashboardQueryPlan JSON object.',
        'Rules:',
        '1. Use ONLY exact column names from schemaContext.columns.',
        '2. For categorical columns, match exact values from schemaContext.categoryValues when possible.',
        '3. For numeric filters (e.g., "over $15k" or "above 1000"), output plain numbers without currency symbols or commas (e.g., "15000") and operator "gt" | "gte" | "lt" | "lte". Note: schemaContext.currencySymbol shows the active display currency.',
        '4. If the user asks for top/best/highest/lowest category by a metric, set groupByColumn to that category column, targetColumn to that metric column, aggregation to "sum" (or "count"), and sortOrder to "desc" (or "asc" for lowest).',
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

      const plan = JSON.parse(rawText);
      res.json({ plan, source: 'gemini' });
    } catch (err) {
      console.error('[Gemini Service]', err);
      res.status(502).json({ error: extractCleanErrorMessage(err) });
    }
  });

  app.post('/api/gemini', async (req, res) => {
    const action = req.body?.action;
    const payload = req.body?.payload ?? {};
    const apiKey = resolveServerApiKey();

    if (!apiKey) {
      res.status(503).json({
        error: 'Missing API Key',
        code: 'API_KEY_MISSING',
      });
      return;
    }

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
          '5. Keep dashboardTitle calm and executive (e.g., "Client Revenue Overview", "Store Sales Overview", "Subscription Overview").',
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

        res.json({ result: JSON.parse(rawText), source: 'gemini' });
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
          '4. When an insight focuses on a specific category, status, or risk group, set filterRule.column and filterRule.value to an exact match from brief.filterableColumns and provide a clear actionLabel (e.g., "Filter Pending Deals"). For general trend insights, set filterRule.column and filterRule.value to "".',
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

        res.json({ result: JSON.parse(rawText), source: 'gemini' });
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
          '3. For numeric filters (e.g., "over $15k" or "above 1000"), output plain numbers without currency symbols or commas (e.g., "15000") and operator "gt" | "gte" | "lt" | "lte". Note: schemaContext.currencySymbol shows the active display currency.',
          '4. If the user asks for top/best/highest/lowest category by a metric, set groupByColumn to that category column, targetColumn to that metric column, aggregation to "sum" (or "count"), and sortOrder to "desc" (or "asc" for lowest).',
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

        res.json({ result: JSON.parse(rawText), source: 'gemini' });
        return;
      }

      res.status(400).json({ error: 'Unsupported action parameter.' });
    } catch (err) {
      console.error('[Gemini Service]', err);
      res.status(502).json({ error: extractCleanErrorMessage(err) });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MetricPulse AI] Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
