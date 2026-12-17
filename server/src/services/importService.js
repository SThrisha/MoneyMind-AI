const prisma = require("../config/db");
const { parseCsv } = require("../utils/csvParser");

async function verifyWorkspaceAndAccount(userId, workspaceId, accountId) {
  const workspace = await prisma.workspace.findFirst({
    where: {
      id: workspaceId,
      members: { some: { userId } },
    },
    select: { id: true },
  });
  if (!workspace) {
    return { error: { status: "NOT_FOUND", message: "Workspace not found or access denied" } };
  }

  const account = await prisma.account.findFirst({
    where: { id: accountId, workspaceId },
    select: { id: true, name: true, balance: true },
  });
  if (!account) {
    return { error: { status: "NOT_FOUND", message: "Account not found in this workspace" } };
  }

  return { workspace, account };
}

function detectColumnMapping(headers) {
  const lower = headers.map((h) => ({ original: h, key: h.toLowerCase().trim() }));
  const findMatch = (exactCandidates, partialCandidates = []) =>
    lower.find((h) => exactCandidates.includes(h.key))?.original ||
    lower.find((h) => partialCandidates.some((c) => h.key.includes(c)))?.original ||
    null;

  return {
    date: findMatch(["date", "txn date", "transaction date", "value date"], ["date"]),
    description: findMatch(["description", "narration", "particulars", "memo", "remarks"], ["description", "narration", "particulars"]),
    amount: findMatch(["amount", "txn amount"], ["amount"]),
    type: findMatch(["type", "dr/cr", "cr/dr"], ["type"]),
    debit: findMatch(["debit", "withdrawal", "dr"], ["debit", "withdrawal"]),
    credit: findMatch(["credit", "deposit", "cr"], ["credit", "deposit"]),
  };
}

function normalizeRow(rowNumber, raw, mapping) {
  const errors = [];
  const rawDate = mapping.date ? raw[mapping.date] : undefined;
  const parsedDate = rawDate ? new Date(rawDate) : null;
  if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
    errors.push("Invalid or missing date");
  }

  const description = mapping.description
    ? String(raw[mapping.description] || "").trim().slice(0, 255)
    : "";

  let amount = null;
  let type = null;

  if (mapping.debit || mapping.credit) {
    const debitVal = mapping.debit ? Number(String(raw[mapping.debit] || "").replace(/,/g, "")) : 0;
    const creditVal = mapping.credit ? Number(String(raw[mapping.credit] || "").replace(/,/g, "")) : 0;

    if (Number.isFinite(creditVal) && creditVal > 0) {
      amount = Math.round(creditVal * 100) / 100;
      type = "INCOME";
    } else if (Number.isFinite(debitVal) && debitVal > 0) {
      amount = Math.round(debitVal * 100) / 100;
      type = "EXPENSE";
    }
  }

  if (amount === null && mapping.amount) {
    const rawAmt = Number(String(raw[mapping.amount] || "").replace(/,/g, ""));
    if (Number.isFinite(rawAmt) && rawAmt !== 0) {
      amount = Math.round(Math.abs(rawAmt) * 100) / 100;
      if (mapping.type) {
        const rawType = String(raw[mapping.type] || "").trim().toUpperCase();
        if (["INCOME", "CR", "CREDIT", "DEPOSIT"].includes(rawType)) {
          type = "INCOME";
        } else if (["EXPENSE", "DR", "DEBIT", "WITHDRAWAL"].includes(rawType)) {
          type = "EXPENSE";
        }
      }
      if (!type) {
        type = rawAmt > 0 ? "INCOME" : "EXPENSE";
      }
    }
  }

  if (!amount || amount <= 0) {
    errors.push("Invalid or non-positive amount");
  }
  if (!type || !["INCOME", "EXPENSE"].includes(type)) {
    errors.push("Unable to determine transaction type (INCOME/EXPENSE)");
  }

  return {
    rowNumber,
    date: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null,
    description: description || "Imported transaction",
    amount,
    type,
    isValid: errors.length === 0,
    errors,
  };
}

function buildDuplicateKey(dateIso, amount, description) {
  const day = new Date(dateIso).toISOString().split("T")[0];
  return `${day}|${Number(amount).toFixed(2)}|${String(description || "").trim().toLowerCase()}`;
}

async function previewCsvImport(userId, { workspaceId, accountId, csvText, columnMapping }) {
  const check = await verifyWorkspaceAndAccount(userId, workspaceId, accountId);
  if (check.error) return check.error;

  const { headers, rows } = parseCsv(csvText);
  if (headers.length === 0 || rows.length === 0) {
    return { status: "BAD_REQUEST", message: "CSV file is empty or has no data rows" };
  }

  const detected = detectColumnMapping(headers);
  const effectiveMapping = { ...detected, ...(columnMapping || {}) };

  const existingTransactions = await prisma.transaction.findMany({
    where: { workspaceId, accountId },
    select: { date: true, amount: true, description: true },
  });

  const existingKeys = new Set(
    existingTransactions.map((t) => buildDuplicateKey(t.date, t.amount, t.description))
  );

  const seenInFile = new Set();
  const previewRows = rows.map(({ rowNumber, raw }) => {
    const normalized = normalizeRow(rowNumber, raw, effectiveMapping);
    let isDuplicate = false;

    if (normalized.isValid) {
      const key = buildDuplicateKey(normalized.date, normalized.amount, normalized.description);
      if (existingKeys.has(key) || seenInFile.has(key)) {
        isDuplicate = true;
      }
      seenInFile.add(key);
    }

    return {
      ...normalized,
      isDuplicate,
    };
  });

  const validRows = previewRows.filter((r) => r.isValid).length;
  const invalidRows = previewRows.filter((r) => !r.isValid).length;
  const duplicateRows = previewRows.filter((r) => r.isValid && r.isDuplicate).length;

  return {
    status: "SUCCESS",
    preview: {
      headers,
      columnMapping: effectiveMapping,
      rows: previewRows,
      summary: {
        totalRows: previewRows.length,
        validRows,
        invalidRows,
        duplicateRows,
      },
    },
  };
}

async function commitCsvImport(
  userId,
  { workspaceId, accountId, csvText, columnMapping, defaultCategoryId = null, skipDuplicates = true }
) {
  const check = await verifyWorkspaceAndAccount(userId, workspaceId, accountId);
  if (check.error) return check.error;

  if (defaultCategoryId) {
    const category = await prisma.category.findFirst({
      where: { id: defaultCategoryId, workspaceId },
      select: { id: true, type: true },
    });
    if (!category) {
      return { status: "NOT_FOUND", message: "Default category not found in this workspace" };
    }
  }

  const previewResult = await previewCsvImport(userId, {
    workspaceId,
    accountId,
    csvText,
    columnMapping,
  });

  if (previewResult.status !== "SUCCESS") {
    return previewResult;
  }

  const { rows } = previewResult.preview;
  const invalidRows = rows.filter((r) => !r.isValid);
  const toImport = rows.filter((r) => r.isValid && (!skipDuplicates || !r.isDuplicate));
  const skippedDuplicates = rows.filter((r) => r.isValid && r.isDuplicate).length;

  if (toImport.length === 0) {
    return {
      status: "BAD_REQUEST",
      message: "No valid non-duplicate transactions to import",
      errors: invalidRows.map((r) => ({ rowNumber: r.rowNumber, errors: r.errors })),
    };
  }

  let balanceDelta = 0;
  for (const row of toImport) {
    balanceDelta += row.type === "INCOME" ? row.amount : -row.amount;
  }

  const result = await prisma.$transaction(async (tx) => {
    const created = await Promise.all(
      toImport.map((row) =>
        tx.transaction.create({
          data: {
            workspaceId,
            accountId,
            categoryId: defaultCategoryId,
            createdById: userId,
            type: row.type,
            amount: row.amount,
            description: row.description,
            date: new Date(row.date),
          },
        })
      )
    );

    const updatedAccount = await tx.account.update({
      where: { id: accountId },
      data: {
        balance: {
          increment: Math.round(balanceDelta * 100) / 100,
        },
      },
    });

    return {
      importedCount: created.length,
      updatedBalance: Number(updatedAccount.balance),
    };
  });

  return {
    status: "SUCCESS",
    importResult: {
      importedCount: result.importedCount,
      skippedDuplicates: skipDuplicates ? skippedDuplicates : 0,
      invalidCount: invalidRows.length,
      errors: invalidRows.map((r) => ({ rowNumber: r.rowNumber, errors: r.errors })),
      updatedBalance: result.updatedBalance,
    },
  };
}

module.exports = {
  previewCsvImport,
  commitCsvImport,
};
