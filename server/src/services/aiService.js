const prisma = require("../config/db");

async function verifyWorkspaceMembership(userId, workspaceId) {
  return prisma.workspace.findFirst({
    where: {
      id: workspaceId,
      members: { some: { userId } },
    },
    select: { id: true, name: true, type: true },
  });
}

function getMonthRange(offsetMonths = 0) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

async function gatherWorkspaceFinancialFacts(workspaceId) {
  const currentMonth = getMonthRange(0);
  const previousMonth = getMonthRange(-1);

  const [accounts, currentTx, previousTx, budgets, savingsGoals] = await Promise.all([
    prisma.account.findMany({
      where: { workspaceId },
      select: { id: true, name: true, type: true, balance: true, currency: true },
    }),
    prisma.transaction.findMany({
      where: { workspaceId, date: { gte: currentMonth.start, lte: currentMonth.end } },
      include: { category: { select: { id: true, name: true, type: true } } },
    }),
    prisma.transaction.findMany({
      where: { workspaceId, date: { gte: previousMonth.start, lte: previousMonth.end } },
      select: { type: true, amount: true },
    }),
    prisma.budget.findMany({
      where: { workspaceId },
      include: { category: { select: { id: true, name: true } } },
    }),
    prisma.savingsGoal.findMany({
      where: { workspaceId },
      select: { id: true, name: true, targetAmount: true, currentAmount: true, status: true, targetDate: true },
    }),
  ]);

  let currentIncome = 0;
  let currentExpenses = 0;
  const categorySpend = new Map();

  for (const tx of currentTx) {
    const amt = Number(tx.amount);
    if (tx.type === "INCOME") currentIncome += amt;
    else if (tx.type === "EXPENSE") {
      currentExpenses += amt;
      const catName = tx.category?.name || "Uncategorized";
      categorySpend.set(catName, (categorySpend.get(catName) || 0) + amt);
    }
  }

  let prevIncome = 0;
  let prevExpenses = 0;
  for (const tx of previousTx) {
    const amt = Number(tx.amount);
    if (tx.type === "INCOME") prevIncome += amt;
    else if (tx.type === "EXPENSE") prevExpenses += amt;
  }

  const topCategories = Array.from(categorySpend.entries())
    .map(([name, amount]) => ({ name, amount: Math.round(amount * 100) / 100 }))
    .sort((a, b) => b.amount - a.amount);

  const totalBalance = accounts.reduce((s, a) => s + Number(a.balance), 0);

  const budgetDetails = budgets.map((b) => {
    const spent = currentTx
      .filter((tx) => tx.type === "EXPENSE" && (!b.categoryId || tx.categoryId === b.categoryId))
      .reduce((s, tx) => s + Number(tx.amount), 0);
    const limit = Number(b.amount);
    return {
      name: b.name,
      category: b.category?.name || "All",
      limit,
      spent: Math.round(spent * 100) / 100,
      remaining: Math.round((limit - spent) * 100) / 100,
    };
  });

  const totalBudgetRemaining = budgetDetails.reduce((s, b) => s + Math.max(0, b.remaining), 0);

  return {
    totalBalance: Math.round(totalBalance * 100) / 100,
    currentMonth: {
      income: Math.round(currentIncome * 100) / 100,
      expenses: Math.round(currentExpenses * 100) / 100,
      netSavings: Math.round((currentIncome - currentExpenses) * 100) / 100,
    },
    previousMonth: {
      income: Math.round(prevIncome * 100) / 100,
      expenses: Math.round(prevExpenses * 100) / 100,
      netSavings: Math.round((prevIncome - prevExpenses) * 100) / 100,
    },
    topCategories,
    accounts: accounts.map((a) => ({
      name: a.name,
      type: a.type,
      balance: Number(a.balance),
      currency: a.currency,
    })),
    budgets: budgetDetails,
    totalBudgetRemaining: Math.round(totalBudgetRemaining * 100) / 100,
    savingsGoals: savingsGoals.map((g) => ({
      name: g.name,
      currentAmount: Number(g.currentAmount),
      targetAmount: Number(g.targetAmount),
      remaining: Math.max(0, Number(g.targetAmount) - Number(g.currentAmount)),
      status: g.status,
    })),
  };
}

function formatINR(val) {
  return `₹${Number(val || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function generateDeterministicInsights(question, facts, workspace) {
  const q = question.toLowerCase();
  const suggestions = [];

  if (facts.topCategories.length > 0 && facts.currentMonth.expenses > 0) {
    const top = facts.topCategories[0];
    const pct = Math.round((top.amount / facts.currentMonth.expenses) * 100);
    if (pct >= 40) {
      suggestions.push(
        `${top.name} accounts for ${pct}% of your expenses this month (${formatINR(top.amount)}). Trimming it by 10% would save ${formatINR(top.amount * 0.1)}.`
      );
    }
  }

  for (const b of facts.budgets) {
    if (b.remaining < 0) {
      suggestions.push(`Your "${b.name}" budget is exceeded by ${formatINR(Math.abs(b.remaining))}.`);
    } else if (b.limit > 0 && b.spent / b.limit >= 0.8) {
      suggestions.push(`Your "${b.name}" budget is at ${Math.round((b.spent / b.limit) * 100)}% usage with ${formatINR(b.remaining)} left.`);
    }
  }

  if (facts.currentMonth.netSavings < 0) {
    suggestions.push("Your expenses exceed your income this month. Consider pausing discretionary spending.");
  } else if (facts.currentMonth.income > 0 && facts.currentMonth.netSavings / facts.currentMonth.income >= 0.2) {
    suggestions.push("You are saving at least 20% of your monthly income — great discipline.");
  }

  let answer;
  if (q.includes("spend") || q.includes("spent") || q.includes("expense")) {
    const topText = facts.topCategories[0]
      ? ` Your highest spending category is ${facts.topCategories[0].name} (${formatINR(facts.topCategories[0].amount)}).`
      : "";
    answer = `In your ${workspace.name} (${workspace.type}) workspace, you have spent ${formatINR(facts.currentMonth.expenses)} this month.${topText}`;
  } else if (q.includes("category") || q.includes("most")) {
    if (facts.topCategories.length === 0) {
      answer = "There are no categorized expenses recorded this month yet.";
    } else {
      const top = facts.topCategories[0];
      answer = `Your highest spending category this month is ${top.name} at ${formatINR(top.amount)}.`;
    }
  } else if (q.includes("budget") || q.includes("remaining")) {
    if (facts.budgets.length === 0) {
      answer = "You do not have any budgets configured in this workspace yet.";
    } else {
      const details = facts.budgets
        .map((b) => `${b.name}: ${formatINR(b.remaining)} remaining (spent ${formatINR(b.spent)} of ${formatINR(b.limit)})`)
        .join("; ");
      answer = `Total remaining across budgets: ${formatINR(facts.totalBudgetRemaining)}. Breakdown — ${details}.`;
    }
  } else if (q.includes("compare") || q.includes("last month") || q.includes("previous")) {
    const expDiff = facts.currentMonth.expenses - facts.previousMonth.expenses;
    const direction = expDiff >= 0 ? `more` : `less`;
    answer = `This month: Income ${formatINR(facts.currentMonth.income)}, Expenses ${formatINR(facts.currentMonth.expenses)}, Net Savings ${formatINR(facts.currentMonth.netSavings)}. Last month: Income ${formatINR(facts.previousMonth.income)}, Expenses ${formatINR(facts.previousMonth.expenses)}, Net Savings ${formatINR(facts.previousMonth.netSavings)}. You spent ${formatINR(Math.abs(expDiff))} ${direction} this month compared to last month.`;
  } else if (q.includes("goal") || q.includes("saving")) {
    const goalText =
      facts.savingsGoals.length > 0
        ? ` Active goals: ${facts.savingsGoals.map((g) => `${g.name} (${formatINR(g.currentAmount)} / ${formatINR(g.targetAmount)})`).join(", ")}.`
        : " No savings goals created yet.";
    answer = `Your net savings this month is ${formatINR(facts.currentMonth.netSavings)} (Income ${formatINR(facts.currentMonth.income)} minus Expenses ${formatINR(facts.currentMonth.expenses)}).${goalText}`;
  } else {
    answer = `Financial Summary for ${workspace.name}: Total Balance is ${formatINR(facts.totalBalance)}. This month you earned ${formatINR(facts.currentMonth.income)}, spent ${formatINR(facts.currentMonth.expenses)}, and saved ${formatINR(facts.currentMonth.netSavings)}. Remaining budget is ${formatINR(facts.totalBudgetRemaining)}.`;
  }

  return { answer, suggestions, provider: "moneymind-analytical-engine" };
}

function buildMinimizedPromptFacts(facts) {
  return {
    totalBalance: facts.totalBalance,
    currentMonth: facts.currentMonth,
    previousMonth: facts.previousMonth,
    topCategories: facts.topCategories,
    totalBudgetRemaining: facts.totalBudgetRemaining,
    budgets: facts.budgets.map((b) => ({
      category: b.category,
      limit: b.limit,
      spent: b.spent,
      remaining: b.remaining,
    })),
    savingsGoals: facts.savingsGoals.map((g) => ({
      currentAmount: g.currentAmount,
      targetAmount: g.targetAmount,
      remaining: g.remaining,
      status: g.status,
    })),
  };
}

async function tryGroqAnswer(question, facts, workspace) {
  const apiKey = (process.env.GROQ_API_KEY || "").trim();
  if (!apiKey) {
    return null;
  }

  const baseUrl = (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/+$/, "");
  const model = (process.env.GROQ_MODEL || "").trim() || "openai/gpt-oss-120b";
  const timeoutMs = Number(process.env.GROQ_TIMEOUT_MS) > 0 ? Number(process.env.GROQ_TIMEOUT_MS) : 8000;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const minimizedFacts = buildMinimizedPromptFacts(facts);
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content:
              "You are MoneyMind-AI, a concise personal finance assistant. Only state numbers from the verified facts provided. Distinguish factual figures from suggestions. Never claim to execute transactions.",
          },
          {
            role: "user",
            content: `Workspace type: ${workspace.type}\nVerified database facts (INR): ${JSON.stringify(minimizedFacts)}\nUser question: ${question}`,
          },
        ],
        temperature: 0.2,
        max_tokens: 400,
      }),
      signal: controller.signal,
    });

    if (!response.ok) return null;
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) return null;

    return {
      answer: content.trim(),
      provider: `groq:${model}`,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function tryOllamaAnswer(question, facts, workspace) {
  const baseUrl = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
  const model = process.env.OLLAMA_MODEL || "llama3.2";

  if (process.env.NODE_ENV === "test" || process.env.DISABLE_OLLAMA === "true") {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const prompt = [
      `You are MoneyMind-AI, a concise personal finance assistant.`,
      `Workspace: ${workspace.name} (${workspace.type}).`,
      `Verified database facts (INR): ${JSON.stringify(facts)}`,
      `Rules: Only state numbers from the verified facts. Distinguish factual figures from suggestions. Never claim to execute transactions.`,
      `User question: ${question}`,
    ].join("\n\n");

    const response = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, stream: false }),
      signal: controller.signal,
    });

    if (!response.ok) return null;
    const data = await response.json();
    if (!data?.response) return null;

    return {
      answer: data.response.trim(),
      provider: `ollama:${model}`,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function selectAiProviderAnswer(question, facts, workspace) {
  const nodeEnv = (process.env.NODE_ENV || "development").trim().toLowerCase();
  if (nodeEnv === "test") {
    return null;
  }
  if (nodeEnv === "production") {
    return tryGroqAnswer(question, facts, workspace);
  }
  return tryOllamaAnswer(question, facts, workspace);
}

async function askFinancialAssistant(userId, { workspaceId, question }) {
  const workspace = await verifyWorkspaceMembership(userId, workspaceId);
  if (!workspace) {
    return { status: "NOT_FOUND", message: "Workspace not found or access denied" };
  }

  const facts = await gatherWorkspaceFinancialFacts(workspaceId);
  const deterministic = generateDeterministicInsights(question, facts, workspace);
  const aiResult = await selectAiProviderAnswer(question, facts, workspace);

  return {
    status: "SUCCESS",
    response: {
      workspace,
      question,
      answer: aiResult ? aiResult.answer : deterministic.answer,
      provider: aiResult ? aiResult.provider : deterministic.provider,
      facts,
      suggestions: deterministic.suggestions,
      disclaimer:
        "Factual figures are calculated directly from your authorized workspace records. Suggestions are informational only; the assistant cannot execute transactions.",
    },
  };
}

module.exports = {
  askFinancialAssistant,
  buildMinimizedPromptFacts,
  selectAiProviderAnswer,
  tryGroqAnswer,
  tryOllamaAnswer,
};
