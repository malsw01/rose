export interface QuoteIn {
  symbol: string
  name: string
  change: number
}

export interface MoneyIdea {
  id: string
  at: string
  title: string
  reasoning: string
  risk: 'low' | 'medium' | 'high'
  symbol: string
}

export interface PaperTrade {
  id: string
  at: string
  symbol: string
  side: 'buy' | 'sell'
  qty: number
  price: number
  pnl: number
}

export interface TradingLimits {
  enabled: boolean
  maxPositionUsd: number
  dailyLossUsd: number
}

const TECH = new Set(['AAPL', 'MSFT', 'NVDA', 'AMD', 'GOOGL', 'META', 'AVGO'])

/** Ideas only. Nothing here places an order. */
export function scanMoves(quotes: QuoteIn[], headlines: string[], now = new Date().toISOString()): MoneyIdea[] {
  const ideas: MoneyIdea[] = []
  const tech = quotes.filter((q) => TECH.has(q.symbol.toUpperCase()))
  const techUp = tech.filter((q) => q.change >= 1.2).length
  if (tech.length >= 2 && techUp >= Math.ceil(tech.length * 0.6)) {
    ideas.push({
      id: `sector-${now}`,
      at: now,
      title: 'Tech is rotating up together',
      symbol: 'XLK',
      risk: 'medium',
      reasoning: `${techUp} of ${tech.length} watched tech names are green. That is sector strength, not a single spike. Size stays small until the paper book proves it.`,
    })
  }
  for (const quote of quotes) {
    const news = headlines.find((title) => title.toLowerCase().includes(quote.name.split(' ')[0].toLowerCase()) || title.toUpperCase().includes(quote.symbol.toUpperCase()))
    if (quote.change >= 2.5) {
      ideas.push({
        id: `${quote.symbol}-up-${now}`,
        at: now,
        title: `${quote.symbol} is running`,
        symbol: quote.symbol,
        risk: quote.change >= 5 ? 'high' : 'medium',
        reasoning: `${quote.name} is ${quote.change.toFixed(1)}% on the day.${news ? ` Headline in view: ${news}.` : ' No fresh headline, so this is price only.'} Not a buy. A paper note until the book is consistent.`,
      })
    } else if (quote.change <= -3) {
      ideas.push({
        id: `${quote.symbol}-down-${now}`,
        at: now,
        title: `${quote.symbol} is sliding`,
        symbol: quote.symbol,
        risk: 'high',
        reasoning: `${quote.name} is ${quote.change.toFixed(1)}%. Falling knives stay on paper. ${news ? news : 'No confirming headline yet.'}`,
      })
    }
  }
  return ideas.slice(0, 4)
}

export function tradingTier(trades: PaperTrade[]): { name: string; maxUsd: number; note: string } {
  const settled = trades.filter((t) => t.pnl !== 0)
  const wins = settled.filter((t) => t.pnl > 0).length
  const rate = settled.length ? wins / settled.length : 0
  if (settled.length >= 30 && rate >= 0.6) {
    return { name: 'standard', maxUsd: 150, note: 'Thirty paper trades and a 60% hit rate. The cap may rise. Live trading stays off until you turn it on.' }
  }
  if (settled.length >= 10 && rate >= 0.55) {
    return { name: 'small', maxUsd: 50, note: 'Ten consistent paper trades. Still paper. The next cap is only a ceiling.' }
  }
  return { name: 'paper', maxUsd: 25, note: 'Paper only. Ten winning-leaning trades are required before the cap can grow.' }
}

export function paperAllowed(limits: TradingLimits, tierMax: number, orderUsd: number, dayLoss: number): string | null {
  if (!limits.enabled) return 'Autonomous trading is off. This would be a paper note only, and even that waits for you.'
  if (orderUsd > Math.min(limits.maxPositionUsd, tierMax)) return `That position is over the cap of $${Math.min(limits.maxPositionUsd, tierMax)}.`
  if (dayLoss >= limits.dailyLossUsd) return 'The daily loss limit is hit. No new risk today.'
  return null
}

export const TRADINGVIEW_NOTE = 'When TradingView desktop is installed, Rose can read that window and move the pointer inside it. She will not send an order. Autonomous trading stays off until you enable it, and even then it starts on paper with a position cap and a daily loss limit.'
