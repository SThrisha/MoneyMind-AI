
const accounts = [
  { name: 'SBI Bank', type: 'Savings Account', balance: 24500, icon: '🏦' },
  { name: 'Kotak Bank', type: 'Savings Account', balance: 15200, icon: '🏛️' },
  { name: 'Physical Cash', type: 'Cash Wallet', balance: 3500, icon: '💵' },
]

const transactions = [
  { name: 'Monthly Salary', category: 'Salary', date: 'Dec 12, 2026', amount: 30000, type: 'income' },
  { name: 'Grocery Shopping', category: 'Food', date: 'Dec 11, 2026', amount: 1800, type: 'expense' },
  { name: 'Petrol', category: 'Transport', date: 'Dec 10, 2026', amount: 1200, type: 'expense' },
  { name: 'Freelance Project', category: 'Freelance', date: 'Dec 09, 2026', amount: 10000, type: 'income' },
  { name: 'Movie & Dinner', category: 'Entertainment', date: 'Dec 08, 2026', amount: 950, type: 'expense' },
]

const monthlyData = [
  { month: 'Jul', income: 65, expense: 35 },
  { month: 'Aug', income: 80, expense: 45 },
  { month: 'Sep', income: 70, expense: 40 },
  { month: 'Oct', income: 90, expense: 55 },
  { month: 'Nov', income: 75, expense: 48 },
  { month: 'Dec', income: 100, expense: 42 },
]

const categories = [
  { name: 'Food & Groceries', amount: 4500, percentage: 35, color: 'bg-blue-500' },
  { name: 'Transport', amount: 2500, percentage: 20, color: 'bg-purple-500' },
  { name: 'Shopping', amount: 3200, percentage: 25, color: 'bg-orange-500' },
  { name: 'Entertainment', amount: 1800, percentage: 14, color: 'bg-pink-500' },
  { name: 'Others', amount: 800, percentage: 6, color: 'bg-slate-400' },
]

const formatCurrency = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)

function SummaryCard({ title, amount, subtitle, icon, color }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <span className={`rounded-lg p-2 text-xl ${color}`}>{icon}</span>
      </div>

      <h2 className="mt-4 text-2xl font-bold text-slate-800">
        {formatCurrency(amount)}
      </h2>

      <p className="mt-2 text-xs text-slate-500">{subtitle}</p>
    </div>
  )
}

function Dashboard() {
  const totalBalance = accounts.reduce(
    (total, account) => total + account.balance,
    0
  )

  return (
    <div className="min-h-screen bg-slate-50 p-5 md:p-8">
      {/* Dashboard heading */}
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            Dashboard Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Here's your financial overview.
          </p>
        </div>

        <span className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600">
          December 2026
        </span>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Total Balance"
          amount={totalBalance}
          subtitle="Across all your accounts"
          icon="💰"
          color="bg-blue-50"
        />

        <SummaryCard
          title="Monthly Income"
          amount={40000}
          subtitle="Income received this month"
          icon="📈"
          color="bg-green-50"
        />

        <SummaryCard
          title="Monthly Expenses"
          amount={15000}
          subtitle="Expenses recorded this month"
          icon="💳"
          color="bg-red-50"
        />

        <SummaryCard
          title="Monthly Savings"
          amount={25000}
          subtitle="Income minus expenses"
          icon="🐷"
          color="bg-purple-50"
        />
      </div>

      {/* Charts section */}
      <div className="mt-7 grid grid-cols-1 gap-6 xl:grid-cols-3">

        {/* Income and expenses chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
          <div className="mb-6">
            <h2 className="font-semibold text-slate-800">
              Income vs Expenses
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Monthly financial comparison
            </p>
          </div>

          <div className="mb-5 flex gap-5 text-sm">
            <span className="flex items-center gap-2 text-slate-600">
              <span className="h-3 w-3 rounded-sm bg-indigo-500" />
              Income
            </span>

            <span className="flex items-center gap-2 text-slate-600">
              <span className="h-3 w-3 rounded-sm bg-orange-400" />
              Expenses
            </span>
          </div>

          <div className="flex h-56 items-end justify-around gap-3 border-b border-slate-200 pb-2">
            {monthlyData.map((item) => (
              <div
                key={item.month}
                className="flex h-full flex-1 flex-col items-center justify-end"
              >
                <div className="flex h-full w-full items-end justify-center gap-1">
                  <div
                    className="w-3/12 rounded-t-md bg-indigo-500 sm:w-5/12"
                    style={{ height: `${item.income}%` }}
                    title={`Income: ${item.income}%`}
                  />

                  <div
                    className="w-3/12 rounded-t-md bg-orange-400 sm:w-5/12"
                    style={{ height: `${item.expense}%` }}
                    title={`Expenses: ${item.expense}%`}
                  />
                </div>

                <span className="mt-2 text-xs text-slate-500">
                  {item.month}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Spending categories */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-800">
            Spending by Category
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Monthly expense breakdown
          </p>

          <div className="mt-6 space-y-5">
            {categories.map((category) => (
              <div key={category.name}>
                <div className="mb-2 flex justify-between text-sm">
                  <span className="text-slate-600">{category.name}</span>
                  <span className="font-medium text-slate-800">
                    {formatCurrency(category.amount)}
                  </span>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${category.color}`}
                    style={{ width: `${category.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Accounts and transactions */}
      <div className="mt-7 grid grid-cols-1 gap-6 xl:grid-cols-2">

        {/* Accounts */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800">
              My Accounts
            </h2>

            <button className="text-sm font-medium text-indigo-600">
              + Add Account
            </button>
          </div>

          <div className="space-y-4">
            {accounts.map((account) => (
              <div
                key={account.name}
                className="flex items-center justify-between rounded-lg bg-slate-50 p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{account.icon}</span>

                  <div>
                    <p className="font-medium text-slate-800">
                      {account.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {account.type}
                    </p>
                  </div>
                </div>

                <p className="font-semibold text-slate-800">
                  {formatCurrency(account.balance)}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Recent transactions */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800">
              Recent Transactions
            </h2>

            <span className="text-sm text-indigo-600">
              View all
            </span>
          </div>

          <div className="space-y-4">
            {transactions.map((transaction) => (
              <div
                key={transaction.name}
                className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"
              >
                <div>
                  <p className="text-sm font-medium text-slate-800">
                    {transaction.name}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {transaction.category} · {transaction.date}
                  </p>
                </div>

                <p
                  className={`whitespace-nowrap text-sm font-semibold ${
                    transaction.type === 'income'
                      ? 'text-green-600'
                      : 'text-red-500'
                  }`}
                >
                  {transaction.type === 'income' ? '+' : '-'}
                  {formatCurrency(transaction.amount)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-slate-400">
        Demonstration dashboard · Sample financial data only
      </p>
    </div>
  )
}

export default Dashboard
