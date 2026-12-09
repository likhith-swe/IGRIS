export type NavItem = { n: string; label: string; href: string; hint: string };
export type NavGroup = { group: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    group: "Observe",
    items: [
      { n: "01", label: "Overview", href: "/dashboard", hint: "Capital, KPIs, allocation, heatmap" },
      { n: "02", label: "Mission Control", href: "/dashboard/mission-control", hint: "Pipeline inspector & strategy fleet" },
      { n: "03", label: "Portfolio", href: "/dashboard/portfolio", hint: "Active portfolio terminal" },
      { n: "04", label: "Optimizer", href: "/dashboard/portfolio/optimizer", hint: "Max Sharpe / Min Variance weights" },
    ],
  },
  {
    group: "Research",
    items: [
      { n: "05", label: "Strategies", href: "/dashboard/strategies", hint: "Directory & ranked comparison" },
      { n: "06", label: "Builder", href: "/dashboard/strategies/builder", hint: "Create a strategy" },
      { n: "07", label: "Backtesting", href: "/dashboard/backtesting", hint: "Deterministic historical runner" },
      { n: "08", label: "Validation", href: "/dashboard/backtesting/validation", hint: "Monte Carlo & walk-forward" },
      { n: "09", label: "Analytics", href: "/dashboard/analytics", hint: "Expectancy, Sharpe, heatmaps" },
    ],
  },
  {
    group: "Simulate",
    items: [
      { n: "10", label: "Paper Trading", href: "/dashboard/paper-trading", hint: "Candle replay console" },
      { n: "11", label: "Market", href: "/dashboard/market", hint: "Options chain & breadth" },
      { n: "12", label: "Nifty Scalper", href: "/dashboard/strategies/nifty-scalper", hint: "High-frequency scalp console" },
      { n: "13", label: "Martingale AI", href: "/dashboard/strategies/nifty-martingale", hint: "25-indicator ×2 executor" },
    ],
  },
  {
    group: "Control",
    items: [
      { n: "14", label: "Risk", href: "/dashboard/risk", hint: "Kill switch, limits, VaR" },
      { n: "15", label: "Observability", href: "/dashboard/observability", hint: "System telemetry" },
    ],
  },
  {
    group: "Workspace",
    items: [
      { n: "16", label: "Journal", href: "/dashboard/journal", hint: "Trade journal" },
      { n: "17", label: "AI Copilot", href: "/dashboard/ai-assistant", hint: "Quant assistant" },
      { n: "18", label: "Marketplace", href: "/dashboard/marketplace", hint: "Module & adapter registry" },
      { n: "19", label: "Power BI", href: "/dashboard/powerbi", hint: "IGRIS_Quant_Analytics.pbip" },
    ],
  },
];

export const FLAT_NAV = NAV.flatMap((g) => g.items);

export function matchNav(pathname: string): NavItem | undefined {
  let best: NavItem | undefined;
  for (const i of FLAT_NAV) {
    const hit = i.href === "/dashboard" ? pathname === "/dashboard" : pathname === i.href || pathname.startsWith(i.href + "/");
    if (hit && (!best || i.href.length > best.href.length)) best = i;
  }
  if (!best && pathname.startsWith("/dashboard/strategies")) best = FLAT_NAV.find((i) => i.href === "/dashboard/strategies");
  return best;
}
