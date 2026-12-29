import purple from './purple.json'
import useWindowSize from '@/hooks/useWindowSize'
import { isOpenDarkModeAtom } from '@/store'
import { LineChart } from 'echarts/charts'
import { GridComponent, TitleComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useAtom } from 'jotai'
import type { FC } from 'react'
import { useEffect, useRef } from 'react'

echarts.registerTheme('purple', purple)
echarts.use([GridComponent, TitleComponent, TooltipComponent, LineChart, CanvasRenderer])

interface LineChartsProps {
  title: string
  data: [string, number][]
  name: string
  suffix?: string
}

const LineCharts: FC<LineChartsProps> = ({ data, title, suffix, name }) => {
  const [isOpenDarkMode] = useAtom(isOpenDarkModeAtom)

  const chartRef = useRef<HTMLDivElement>(null)

  const { width, height } = useWindowSize()

  useEffect(() => {
    if (!chartRef.current || !data.length) return

    let chart = echarts.getInstanceByDom(chartRef.current)
    chart?.dispose()

    chart = echarts.init(chartRef.current, isOpenDarkMode ? 'purple' : 'light')

    const accentColor = isOpenDarkMode ? '#f97316' : '#ea580c'
    const textColor = isOpenDarkMode ? '#a1a1aa' : '#52525b'
    const splitLineColor = isOpenDarkMode ? '#27272a' : '#e4e4e7'

    const option = {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis' },
      grid: {
        left: '8%',
        right: '6%',
        top: '16%',
        bottom: '12%',
      },
      xAxis: {
        type: 'time',
        axisLine: { lineStyle: { color: splitLineColor } },
        axisLabel: { color: textColor, fontFamily: 'JetBrains Mono, monospace' },
        axisPointer: {
          label: {
            formatter: function (params: { seriesData: [{ data: [string, number] }] }) {
              return params.seriesData[0].data[0]
            },
          },
        },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: splitLineColor, type: 'dashed' } },
        axisLabel: { color: textColor, fontFamily: 'JetBrains Mono, monospace', formatter: (value: number) => value + (suffix || '') },
      },
      series: [
        {
          name,
          type: 'line',
          smooth: true,
          data: data,
          itemStyle: { color: accentColor },
          lineStyle: { color: accentColor, width: 2 },
          emphasis: { focus: 'series' },
        },
      ],
    }

    chart.setOption(option)
  }, [data, title, suffix, name, isOpenDarkMode])

  useEffect(() => {
    if (!chartRef.current) return
    const chart = echarts.getInstanceByDom(chartRef.current)
    chart?.resize()
  }, [width, height, chartRef])

  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</div>
      <div style={{ width: '100%', height: '100%' }} ref={chartRef} className="line-chart flex-grow"></div>
    </div>
  )
}

export default LineCharts
