const path = require("path");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const { BetaAnalyticsDataClient } = require("@google-analytics/data");
const { AnalyticsAdminServiceClient } = require("@google-analytics/admin").v1beta;
const { z } = require("zod");

const CREDENTIAL_PATH = path.join(__dirname, "..", "credential.json");

const analyticsDataClient = new BetaAnalyticsDataClient({
  keyFilename: CREDENTIAL_PATH,
});
const adminClient = new AnalyticsAdminServiceClient({
  keyFilename: CREDENTIAL_PATH,
});

const server = new McpServer({
  name: "google-analytics-mcp",
  version: "1.0.0",
});

// プロパティ一覧
server.registerTool("list_properties", {
  description: "List GA4 properties accessible to the service account",
}, async () => {
  try {
    const [accounts] = await adminClient.listAccounts();
    const results = [];

    for (const account of accounts) {
      const accountId = account.name.split("/")[1];
      const iterable = adminClient.listPropertiesAsync({
        filter: `parent:accounts/${accountId}`,
      });
      for await (const property of iterable) {
        results.push({
          propertyId: property.name.split("/")[1],
          displayName: property.displayName,
          account: account.displayName,
        });
      }
    }

    return {
      content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Error: ${error.message}` }],
      isError: true,
    };
  }
});

// 概要レポート
server.registerTool("get_overview", {
  description: "Get overview metrics for a GA4 property (users, sessions, pageviews, engagement rate)",
  inputSchema: {
    propertyId: z.string().describe("GA4 property ID (e.g. 123456789)"),
    startDate: z.string().default("28daysAgo").describe("Start date (YYYY-MM-DD or relative like 7daysAgo)"),
    endDate: z.string().default("today").describe("End date (YYYY-MM-DD or today)"),
  },
}, async ({ propertyId, startDate, endDate }) => {
  try {
    const [response] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [{ startDate, endDate }],
      metrics: [
        { name: "activeUsers" },
        { name: "sessions" },
        { name: "screenPageViews" },
        { name: "engagementRate" },
        { name: "averageSessionDuration" },
        { name: "bounceRate" },
      ],
    });

    const row = response.rows?.[0];
    if (!row) {
      return { content: [{ type: "text", text: "No data found." }] };
    }

    const result = {
      period: `${startDate} ~ ${endDate}`,
      activeUsers: row.metricValues[0].value,
      sessions: row.metricValues[1].value,
      pageViews: row.metricValues[2].value,
      engagementRate: `${(parseFloat(row.metricValues[3].value) * 100).toFixed(1)}%`,
      avgSessionDuration: `${parseFloat(row.metricValues[4].value).toFixed(0)}s`,
      bounceRate: `${(parseFloat(row.metricValues[5].value) * 100).toFixed(1)}%`,
    };

    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Error: ${error.message}` }],
      isError: true,
    };
  }
});

// トップページ
server.registerTool("get_top_pages", {
  description: "Get top pages by page views for a GA4 property",
  inputSchema: {
    propertyId: z.string().describe("GA4 property ID"),
    startDate: z.string().default("28daysAgo").describe("Start date"),
    endDate: z.string().default("today").describe("End date"),
    limit: z.number().default(20).describe("Max number of pages to return"),
  },
}, async ({ propertyId, startDate, endDate, limit }) => {
  try {
    const [response] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [{ startDate, endDate }],
      dimensions: [
        { name: "pageTitle" },
        { name: "pagePath" },
      ],
      metrics: [
        { name: "screenPageViews" },
        { name: "activeUsers" },
      ],
      orderBys: [
        { metric: { metricName: "screenPageViews" }, desc: true },
      ],
      limit,
    });

    const rows = (response.rows || []).map((row) => ({
      title: row.dimensionValues[0].value,
      path: row.dimensionValues[1].value,
      pageViews: row.metricValues[0].value,
      users: row.metricValues[1].value,
    }));

    return {
      content: [{ type: "text", text: JSON.stringify(rows, null, 2) }],
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Error: ${error.message}` }],
      isError: true,
    };
  }
});

// 流入元
server.registerTool("get_traffic_sources", {
  description: "Get traffic sources breakdown for a GA4 property",
  inputSchema: {
    propertyId: z.string().describe("GA4 property ID"),
    startDate: z.string().default("28daysAgo").describe("Start date"),
    endDate: z.string().default("today").describe("End date"),
  },
}, async ({ propertyId, startDate, endDate }) => {
  try {
    const [response] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [{ startDate, endDate }],
      dimensions: [
        { name: "sessionSource" },
        { name: "sessionMedium" },
      ],
      metrics: [
        { name: "sessions" },
        { name: "activeUsers" },
      ],
      orderBys: [
        { metric: { metricName: "sessions" }, desc: true },
      ],
      limit: 20,
    });

    const rows = (response.rows || []).map((row) => ({
      source: row.dimensionValues[0].value,
      medium: row.dimensionValues[1].value,
      sessions: row.metricValues[0].value,
      users: row.metricValues[1].value,
    }));

    return {
      content: [{ type: "text", text: JSON.stringify(rows, null, 2) }],
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Error: ${error.message}` }],
      isError: true,
    };
  }
});

// 日別トレンド
server.registerTool("get_daily_trend", {
  description: "Get daily trend of key metrics for a GA4 property",
  inputSchema: {
    propertyId: z.string().describe("GA4 property ID"),
    startDate: z.string().default("28daysAgo").describe("Start date"),
    endDate: z.string().default("today").describe("End date"),
    metrics: z.array(z.string()).default(["activeUsers", "sessions", "screenPageViews"]).describe("Metrics to track daily"),
  },
}, async ({ propertyId, startDate, endDate, metrics }) => {
  try {
    const [response] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "date" }],
      metrics: metrics.map((name) => ({ name })),
      orderBys: [{ dimension: { dimensionName: "date" }, desc: false }],
      limit: 90,
    });

    const metHeaders = (response.metricHeaders || []).map((h) => h.name);
    const rows = (response.rows || []).map((row) => {
      const d = row.dimensionValues[0].value;
      const obj = { date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` };
      metHeaders.forEach((h, i) => { obj[h] = row.metricValues[i].value; });
      return obj;
    });

    return {
      content: [{ type: "text", text: JSON.stringify(rows, null, 2) }],
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Error: ${error.message}` }],
      isError: true,
    };
  }
});

// デバイス別
server.registerTool("get_device_breakdown", {
  description: "Get device category breakdown (desktop, mobile, tablet) for a GA4 property",
  inputSchema: {
    propertyId: z.string().describe("GA4 property ID"),
    startDate: z.string().default("28daysAgo").describe("Start date"),
    endDate: z.string().default("today").describe("End date"),
  },
}, async ({ propertyId, startDate, endDate }) => {
  try {
    const [response] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "deviceCategory" }],
      metrics: [
        { name: "activeUsers" },
        { name: "sessions" },
        { name: "screenPageViews" },
        { name: "engagementRate" },
      ],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    });

    const rows = (response.rows || []).map((row) => ({
      device: row.dimensionValues[0].value,
      users: row.metricValues[0].value,
      sessions: row.metricValues[1].value,
      pageViews: row.metricValues[2].value,
      engagementRate: `${(parseFloat(row.metricValues[3].value) * 100).toFixed(1)}%`,
    }));

    return {
      content: [{ type: "text", text: JSON.stringify(rows, null, 2) }],
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Error: ${error.message}` }],
      isError: true,
    };
  }
});

// 国別アクセス
server.registerTool("get_geo_breakdown", {
  description: "Get geographic breakdown (by country) for a GA4 property",
  inputSchema: {
    propertyId: z.string().describe("GA4 property ID"),
    startDate: z.string().default("28daysAgo").describe("Start date"),
    endDate: z.string().default("today").describe("End date"),
    limit: z.number().default(20).describe("Max countries to return"),
  },
}, async ({ propertyId, startDate, endDate, limit }) => {
  try {
    const [response] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "country" }],
      metrics: [
        { name: "activeUsers" },
        { name: "sessions" },
        { name: "engagementRate" },
      ],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit,
    });

    const rows = (response.rows || []).map((row) => ({
      country: row.dimensionValues[0].value,
      users: row.metricValues[0].value,
      sessions: row.metricValues[1].value,
      engagementRate: `${(parseFloat(row.metricValues[2].value) * 100).toFixed(1)}%`,
    }));

    return {
      content: [{ type: "text", text: JSON.stringify(rows, null, 2) }],
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Error: ${error.message}` }],
      isError: true,
    };
  }
});

// カスタムレポート
server.registerTool("run_report", {
  description: "Run a custom GA4 report with specified dimensions and metrics",
  inputSchema: {
    propertyId: z.string().describe("GA4 property ID"),
    startDate: z.string().default("28daysAgo").describe("Start date"),
    endDate: z.string().default("today").describe("End date"),
    dimensions: z.array(z.string()).describe("Dimension names (e.g. ['country', 'deviceCategory'])"),
    metrics: z.array(z.string()).describe("Metric names (e.g. ['activeUsers', 'sessions'])"),
    limit: z.number().default(25).describe("Max rows to return"),
  },
}, async ({ propertyId, startDate, endDate, dimensions, metrics, limit }) => {
  try {
    const [response] = await analyticsDataClient.runReport({
      property: `properties/${propertyId}`,
      dateRanges: [{ startDate, endDate }],
      dimensions: dimensions.map((name) => ({ name })),
      metrics: metrics.map((name) => ({ name })),
      limit,
    });

    const dimHeaders = (response.dimensionHeaders || []).map((h) => h.name);
    const metHeaders = (response.metricHeaders || []).map((h) => h.name);
    const rows = (response.rows || []).map((row) => {
      const obj = {};
      dimHeaders.forEach((h, i) => { obj[h] = row.dimensionValues[i].value; });
      metHeaders.forEach((h, i) => { obj[h] = row.metricValues[i].value; });
      return obj;
    });

    return {
      content: [{ type: "text", text: JSON.stringify(rows, null, 2) }],
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Error: ${error.message}` }],
      isError: true,
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
