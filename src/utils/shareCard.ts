type MetricBlock = {
  label: string
  value: string
  accent?: boolean
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function downloadCanvas(canvas: HTMLCanvasElement, filename: string) {
  const url = canvas.toDataURL('image/png')
  const link = document.createElement('a')
  link.download = filename
  link.href = url
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

function renderSwissCard(options: {
  eyebrow: string
  title: string
  subtitle: string
  metrics: MetricBlock[]
  footerLeft: string
  footerRight: string
  filename: string
}) {
  const width = 960
  const rows = Math.ceil(options.metrics.length / 3)
  const height = 340 + rows * 148
  const dpr = 2
  const canvas = document.createElement('canvas')
  canvas.width = width * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.scale(dpr, dpr)

  // Background
  ctx.fillStyle = '#09090b'
  ctx.fillRect(0, 0, width, height)

  // Subtle top orange bar
  ctx.fillStyle = '#ea580c'
  ctx.fillRect(0, 0, width, 6)

  // Grid dot accent
  ctx.fillStyle = 'rgba(255,255,255,0.04)'
  for (let x = 40; x < width; x += 32) {
    for (let y = 40; y < height; y += 32) {
      ctx.fillRect(x, y, 2, 2)
    }
  }

  // Brand mark
  drawRoundedRect(ctx, 56, 52, 40, 40, 10)
  ctx.fillStyle = '#fafafa'
  ctx.fill()
  ctx.fillStyle = '#09090b'
  ctx.font = 'bold 20px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('K', 76, 73)

  ctx.textAlign = 'left'
  ctx.fillStyle = '#fafafa'
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif'
  ctx.fillText('KeyFlow', 110, 72)

  // Eyebrow badge
  ctx.fillStyle = '#f97316'
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText(options.eyebrow, 56, 134)

  // Title & subtitle
  ctx.fillStyle = '#fafafa'
  ctx.font = 'bold 38px system-ui, -apple-system, sans-serif'
  ctx.fillText(options.title, 56, 180)

  ctx.fillStyle = '#a1a1aa'
  ctx.font = '16px system-ui, -apple-system, sans-serif'
  ctx.fillText(options.subtitle, 56, 218)

  // Metric cards grid
  const startY = 258
  const gap = 20
  const cardW = (width - 112 - gap * 2) / 3
  const cardH = 124

  options.metrics.forEach((metric, index) => {
    const col = index % 3
    const row = Math.floor(index / 3)
    const x = 56 + col * (cardW + gap)
    const y = startY + row * (cardH + gap)

    drawRoundedRect(ctx, x, y, cardW, cardH, 14)
    ctx.fillStyle = metric.accent ? 'rgba(234,88,12,0.12)' : '#18181b'
    ctx.fill()
    ctx.strokeStyle = metric.accent ? 'rgba(249,115,22,0.5)' : '#27272a'
    ctx.lineWidth = 1.5
    ctx.stroke()

    ctx.fillStyle = '#a1a1aa'
    ctx.font = '14px system-ui, -apple-system, sans-serif'
    ctx.fillText(metric.label, x + 22, y + 36)

    ctx.fillStyle = metric.accent ? '#fb923c' : '#fafafa'
    ctx.font = 'bold 34px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(metric.value, x + 22, y + 84)
  })

  // Footer
  ctx.strokeStyle = '#27272a'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(56, height - 68)
  ctx.lineTo(width - 56, height - 68)
  ctx.stroke()

  ctx.fillStyle = '#71717a'
  ctx.font = '14px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText(options.footerLeft, 56, height - 36)
  ctx.textAlign = 'right'
  ctx.fillText(options.footerRight, width - 56, height - 36)

  downloadCanvas(canvas, options.filename)
}

export function downloadStatsCardPng(stats: {
  streakDays: number
  totalPracticed: number
  masteredCount: number
  toStrengthenCount: number
  sentenceCount: number
  articleCount: number
}) {
  const dateStr = new Date().toLocaleDateString('zh-CN')
  renderSwissCard({
    eyebrow: 'KEYFLOW · LEARNING REPORT',
    title: '我的学习数据卡片',
    subtitle: '单词 · 句子 · 文章 练习累计报告',
    metrics: [
      { label: '连续打卡', value: `${stats.streakDays} 天`, accent: true },
      { label: '累计练习单词', value: `${stats.totalPracticed}` },
      { label: '已记牢单词', value: `${stats.masteredCount}` },
      { label: '待巩固单词', value: `${stats.toStrengthenCount}` },
      { label: '已练句子', value: `${stats.sentenceCount}` },
      { label: '完成文章', value: `${stats.articleCount}` },
    ],
    footerLeft: `Generated on ${dateStr}`,
    footerRight: 'KeyFlow Typing Instrument',
    filename: `KeyFlow-Stats-${Date.now()}.png`,
  })
}

export function downloadYearReviewPng(review: {
  year: number
  activeDays: number
  longestStreak: number
  totalWords: number
  uniqueWords: number
  sentenceCount: number
  articleCount: number
  avgWpm: number
  avgAccuracy: number
  topDictName: string
}) {
  renderSwissCard({
    eyebrow: `KEYFLOW · ${review.year} YEAR IN REVIEW`,
    title: `${review.year} 年度学习回顾`,
    subtitle: review.topDictName ? `最常练习词库：${review.topDictName}` : '坚持敲下的每一个按键，都是肌肉记忆的积累',
    metrics: [
      { label: '活跃天数', value: `${review.activeDays} 天`, accent: true },
      { label: '最长连续打卡', value: `${review.longestStreak} 天` },
      { label: '累计练词', value: `${review.totalWords}` },
      { label: '平均速度', value: `${review.avgWpm} WPM` },
      { label: '平均正确率', value: `${review.avgAccuracy}%` },
      { label: '句子 / 文章', value: `${review.sentenceCount} / ${review.articleCount}` },
    ],
    footerLeft: `${review.year} · ${review.uniqueWords} unique words practiced`,
    footerRight: 'KeyFlow Typing Instrument',
    filename: `KeyFlow-YearReview-${review.year}.png`,
  })
}
