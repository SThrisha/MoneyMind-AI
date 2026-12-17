const {
  buildMinimizedPromptFacts,
  selectAiProviderAnswer,
  tryGroqAnswer,
} = require("../services/aiService");

describe("AI Provider Selection and Groq Integration", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  const sampleWorkspace = { id: 1, name: "Personal Private Name", type: "PERSONAL" };
  const sampleFacts = {
    totalBalance: 50000,
    currentMonth: { income: 60000, expenses: 25000, netSavings: 35000 },
    previousMonth: { income: 55000, expenses: 20000, netSavings: 35000 },
    topCategories: [{ name: "Dining", amount: 12000 }],
    accounts: [{ name: "HDFC Salary 1234", type: "BANK", balance: 50000, currency: "INR" }],
    budgets: [{ name: "Food Budget", category: "Dining", limit: 15000, spent: 12000, remaining: 3000 }],
    totalBudgetRemaining: 3000,
    savingsGoals: [{ name: "Emergency Fund", currentAmount: 10000, targetAmount: 50000, remaining: 40000, status: "ACTIVE" }],
  };

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
    jest.restoreAllMocks();
    jest.resetModules();
  });

  test("minimizes personal/account identifiers before sending facts to Groq", () => {
    const minimized = buildMinimizedPromptFacts(sampleFacts);
    const serialized = JSON.stringify(minimized);

    expect(serialized).not.toContain("HDFC Salary 1234");
    expect(serialized).not.toContain("Food Budget");
    expect(serialized).not.toContain("Emergency Fund");
    expect(minimized.totalBalance).toBe(50000);
    expect(minimized.currentMonth.expenses).toBe(25000);
    expect(minimized.topCategories).toEqual([{ name: "Dining", amount: 12000 }]);
  });

  test("selects local Ollama provider in development", async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "development",
      OLLAMA_BASE_URL: "http://localhost:11434",
      OLLAMA_MODEL: "llama3.2",
      DISABLE_OLLAMA: "false",
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ response: "Ollama response text" }),
    });

    const result = await selectAiProviderAnswer("How much did I spend?", sampleFacts, sampleWorkspace);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toBe("http://localhost:11434/api/generate");
    expect(result).toEqual({
      answer: "Ollama response text",
      provider: "ollama:llama3.2",
    });
  });

  test("selects Groq provider in production and returns formatted response", async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "production",
      GROQ_API_KEY: "gsk_test_key_1234567890",
      GROQ_MODEL: "openai/gpt-oss-120b",
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: "You spent ₹25,000 this month." } }],
      }),
    });

    const result = await selectAiProviderAnswer("How much did I spend?", sampleFacts, sampleWorkspace);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(options.headers.Authorization).toBe("Bearer gsk_test_key_1234567890");

    const parsedBody = JSON.parse(options.body);
    expect(parsedBody.model).toBe("openai/gpt-oss-120b");
    expect(JSON.stringify(parsedBody.messages)).not.toContain("HDFC Salary 1234");
    expect(JSON.stringify(parsedBody.messages)).not.toContain("Personal Private Name");

    expect(result).toEqual({
      answer: "You spent ₹25,000 this month.",
      provider: "groq:openai/gpt-oss-120b",
    });
  });

  test("returns null without calling fetch when GROQ_API_KEY is missing", async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "production",
      GROQ_API_KEY: "",
    };

    global.fetch = jest.fn();

    const result = await tryGroqAnswer("Summary?", sampleFacts, sampleWorkspace);

    expect(result).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("returns null safely on Groq API error or invalid response", async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "production",
      GROQ_API_KEY: "gsk_test_key_1234567890",
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({ error: { message: "Bad gateway" } }),
    });
    expect(await tryGroqAnswer("Summary?", sampleFacts, sampleWorkspace)).toBeNull();

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [] }),
    });
    expect(await tryGroqAnswer("Summary?", sampleFacts, sampleWorkspace)).toBeNull();
  });

  test("handles Groq request timeout / network abort safely", async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "production",
      GROQ_API_KEY: "gsk_test_key_1234567890",
      GROQ_TIMEOUT_MS: "50",
    };

    const abortErr = new Error("The operation was aborted");
    abortErr.name = "AbortError";
    global.fetch = jest.fn().mockRejectedValue(abortErr);

    const result = await tryGroqAnswer("Summary?", sampleFacts, sampleWorkspace);
    expect(result).toBeNull();
  });

  test("askFinancialAssistant preserves response structure with Groq and analytical fallback", async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "production",
      DATABASE_PROVIDER: "postgresql",
      GROQ_API_KEY: "gsk_test_key_1234567890",
    };

    let isolatedAsk;
    jest.isolateModules(() => {
      jest.doMock("../config/db", () => ({
        workspace: { findFirst: jest.fn().mockResolvedValue(sampleWorkspace) },
        account: { findMany: jest.fn().mockResolvedValue([{ id: 1, name: "Bank", type: "BANK", balance: 50000, currency: "INR" }]) },
        transaction: { findMany: jest.fn().mockResolvedValue([]) },
        budget: { findMany: jest.fn().mockResolvedValue([]) },
        savingsGoal: { findMany: jest.fn().mockResolvedValue([]) },
      }));
      ({ askFinancialAssistant: isolatedAsk } = require("../services/aiService"));
    });

    // 1. Groq success
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: "Groq summary answer" } }],
      }),
    });
    const groqRes = await isolatedAsk(1, { workspaceId: 1, question: "Give me a summary" });
    expect(groqRes.status).toBe("SUCCESS");
    expect(groqRes.response).toMatchObject({
      workspace: sampleWorkspace,
      question: "Give me a summary",
      answer: "Groq summary answer",
      provider: "groq:openai/gpt-oss-120b",
    });
    expect(groqRes.response.facts).toBeDefined();
    expect(Array.isArray(groqRes.response.suggestions)).toBe(true);
    expect(groqRes.response.disclaimer).toBeTruthy();

    // 2. Analytical fallback on Groq failure
    global.fetch = jest.fn().mockRejectedValue(new Error("Network failure"));
    const fallbackRes = await isolatedAsk(1, { workspaceId: 1, question: "Give me a summary" });
    expect(fallbackRes.status).toBe("SUCCESS");
    expect(fallbackRes.response.provider).toBe("moneymind-analytical-engine");
    expect(fallbackRes.response.answer).toContain("Financial Summary");
    expect(fallbackRes.response.facts).toBeDefined();
    expect(fallbackRes.response.disclaimer).toBeTruthy();
  });
});
