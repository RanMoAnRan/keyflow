import { dictionaries } from '@/resources/dictionary'
import { libraryArticles } from '@/resources/libraryArticles'
import type { Dictionary } from '@/typings'
import {
  FREE_CURATED_ARTICLE_LIMIT,
  FREE_DAILY_SENTENCE_LIMIT,
  FREE_DICT_TRIAL_CHAPTERS,
  FREE_FULL_DICT_IDS,
  isProDictionary,
} from '@/utils/entitlements'

export type DemoWord = {
  name: string
  usphone: string
  trans: string
  example: string
  exampleZh: string
  tag: string
}

export const DEMO_WORDS: DemoWord[] = [
  {
    name: 'algorithm',
    usphone: 'ˈæl.ɡə.rɪð.əm',
    trans: 'n. 算法，计算规则',
    example: 'Every clean algorithm starts with clarity.',
    exampleZh: '每个简洁的算法都始于清晰的表达。',
    tag: '编程词',
  },
  {
    name: 'eloquent',
    usphone: 'ˈel.ə.kwənt',
    trans: 'adj. 流畅有力的，雄辩的',
    example: 'Good writing feels effortless and eloquent.',
    exampleZh: '好的表达往往举重若轻、流畅有力。',
    tag: '进阶词',
  },
  {
    name: 'serendipity',
    usphone: 'ˌser.ənˈdɪp.ə.ti',
    trans: 'n. 不期而遇的美好发现',
    example: 'Reading daily invites quiet serendipity.',
    exampleZh: '每天阅读会带来不期而遇的发现。',
    tag: '文学词',
  },
  {
    name: 'rhythm',
    usphone: 'ˈrɪð.əm',
    trans: 'n. 节奏，韵律',
    example: 'Typing builds a quiet rhythm for memory.',
    exampleZh: '敲击为记忆建立安静的节奏。',
    tag: '高频词',
  },
]

export type LearningStage = {
  step: string
  title: string
  shortTitle: string
  summary: string
  detail: string
  shortcutKeys: string[]
  shortcutHint: string
  route: string
  routeLabel: string
  points: string[]
}

export const LEARNING_STAGES: LearningStage[] = [
  {
    step: '01',
    title: '肌肉记忆输入',
    shortTitle: '打字背词',
    summary: '拼写、发音与机械键音一次完成。',
    detail: '按章节拆分词表，实时记录击键速度与准确率；开启默写后隐藏字母，用指尖直接回忆拼写而不是靠眼神扫视。',
    shortcutKeys: ['Tab', '·', 'Ctrl', '+', 'J'],
    shortcutHint: 'Tab 暂看提示 · Ctrl + J 重听发音',
    route: '/',
    routeLabel: '进入打字练习',
    points: ['支持默写、循环单练与错键即时提示', '内置多套机械键盘与反馈音效，节奏更稳', '自动把易错词沉淀到错题本，方便回炉'],
  },
  {
    step: '02',
    title: '音节拆分与自然拼读',
    shortTitle: '音节拼读',
    summary: '拆开长词结构，看懂读音规律。',
    detail: '英文词库下可直接开启彩色音节胶囊，配合重音标记降低拼写负担；PRO 进一步展开元辅音组合与静音字母口诀对照。',
    shortcutKeys: ['Ctrl', '+', 'V'],
    shortcutHint: 'Ctrl + V 切换默写，音节自动隐藏字母',
    route: '/',
    routeLabel: '在练习中开启',
    points: ['音节拆分免费开放，默写时自动隐藏字母', '重音音节加粗标记，拼读与听觉同步对齐', '自然拼读对照 IPA 音标，悬停查看规则口诀'],
  },
  {
    step: '03',
    title: '句子听写与双语精读',
    shortTitle: '语境精读',
    summary: '从孤立单词走进真实句子与文章。',
    detail: '把背过的词放进句子与文章里重新敲一遍：三阶段听写训练耳朵与拼写，文章库提供双语对照与逐段语音朗读。',
    shortcutKeys: ['Ctrl', '+', 'Shift', '+', 'V'],
    shortcutHint: 'Ctrl + Shift + V 随时显隐译文与释义',
    route: '/article-gallery',
    routeLabel: '浏览文章库',
    points: [
      `收录 ${libraryArticles.length} 篇分层双语文章，覆盖入门到进阶`,
      `免费开放 ${FREE_CURATED_ARTICLE_LIMIT} 篇精选文章与每日 ${FREE_DAILY_SENTENCE_LIMIT} 句听写额度`,
      'PRO 支持全部文章库、无限听写与粘贴自建精读',
    ],
  },
  {
    step: '04',
    title: '每日复习与数据复盘',
    shortTitle: '复习闭环',
    summary: '数据留在本机，按节奏提醒回顾。',
    detail: '错题本、生词/熟词本、每日间隔复习与 WPM 统计打通成闭环。常用练习数据本地优先保存，打开即练无需等待。',
    shortcutKeys: ['←', '→'],
    shortcutHint: '错题本内左右方向键快速翻阅复盘',
    route: '/review',
    routeLabel: '前往每日复习',
    points: ['标熟单词自动跳过，把时间留给真正生词', '可视化查看练习时长、速度趋势与键位错率', '支持年度回顾海报与自定义词库导入'],
  },
]

export type ShowcaseDictItem = {
  id: string
  name: string
  description: string
  length: number
  isPro: boolean
}

export type DictShowcaseCategory = {
  key: string
  label: string
  totalCount: number
  items: ShowcaseDictItem[]
}

export type DictionaryShowcase = {
  totalDicts: number
  totalArticles: number
  freeDictCount: number
  freeArticleLimit: number
  freeDailySentences: number
  tabs: DictShowcaseCategory[]
}

function pickSampleDicts(pool: Dictionary[], preferredIds: string[], limit = 6): ShowcaseDictItem[] {
  const poolById = new Map<string, Dictionary>()
  pool.forEach((dict) => {
    poolById.set(dict.id, dict)
  })

  const picked: Dictionary[] = []
  const pickedIds = new Set<string>()

  preferredIds.forEach((id) => {
    const found = poolById.get(id)
    if (found && !pickedIds.has(found.id) && picked.length < limit) {
      picked.push(found)
      pickedIds.add(found.id)
    }
  })

  for (let i = 0; i < pool.length && picked.length < limit; i += 1) {
    const dict = pool[i]
    if (!pickedIds.has(dict.id)) {
      picked.push(dict)
      pickedIds.add(dict.id)
    }
  }

  return picked.map((dict) => ({
    id: dict.id,
    name: dict.name,
    description: dict.description,
    length: dict.length,
    isPro: isProDictionary(dict.id),
  }))
}

export function getDictionaryShowcase(): DictionaryShowcase {
  const chinaPool = dictionaries.filter((d) => d.category === '中国考试')
  const intlPool = dictionaries.filter((d) => d.category === '国际考试')
  const codePool = dictionaries.filter((d) => d.category === '代码练习')
  const youthPool = dictionaries.filter((d) => d.category === '青少年英语' || d.id === 'nce1' || d.id === 'nce2')
  const multiLangPool = dictionaries.filter(
    (d) => d.category === '日语学习' || d.category === '德语学习' || d.category === '专业词汇' || d.category === '英语学习',
  )

  const tabs: DictShowcaseCategory[] = [
    {
      key: 'china-exam',
      label: '中国考试',
      totalCount: chinaPool.length,
      items: pickSampleDicts(chinaPool, ['cet4', 'cet6', 'kaoyan', 'cet4-outline', 'cet6-outline', 'tem4-outline']),
    },
    {
      key: 'intl-exam',
      label: '国际考试',
      totalCount: intlPool.length,
      items: pickSampleDicts(intlPool, ['ielts', 'toefl', 'gre', 'sat', 'gre3000', 'toefl-writing']),
    },
    {
      key: 'code',
      label: '代码练习',
      totalCount: codePool.length,
      items: pickSampleDicts(codePool, ['coder', 'jsArray', 'python-builtin']),
    },
    {
      key: 'youth',
      label: '青少年与教材',
      totalCount: youthPool.length,
      items: pickSampleDicts(youthPool, ['gaokao3500', 'zhongkaohexin', 'nce1', 'nce2', 'senior-phrases', 'junior-phrases']),
    },
    {
      key: 'multi-lang',
      label: '多语言与专业',
      totalCount: multiLangPool.length,
      items: pickSampleDicts(multiLangPool, [
        'japanese-hiragana',
        'japanese-katakana',
        'biomedical-terms',
        'medical-english',
        'aviation',
        'japanese001',
      ]),
    },
  ]

  return {
    totalDicts: dictionaries.length,
    totalArticles: libraryArticles.length,
    freeDictCount: FREE_FULL_DICT_IDS.size,
    freeArticleLimit: FREE_CURATED_ARTICLE_LIMIT,
    freeDailySentences: FREE_DAILY_SENTENCE_LIMIT,
    tabs,
  }
}

export const FREE_BOUNDARY_ITEMS: string[] = [
  `${FREE_FULL_DICT_IDS.size} 本高频基础词库全章节免费（CET-4/6、高考、中考、新概念 1-2、程序员词库、五十音）`,
  `PRO 词库免费开放前 ${FREE_DICT_TRIAL_CHAPTERS} 章试练`,
  '单词音节拆分、发音朗读与机械键盘音效完整可用',
  `精选 ${FREE_CURATED_ARTICLE_LIMIT} 篇双语文章与每日 ${FREE_DAILY_SENTENCE_LIMIT} 句听写训练`,
  '错题本与基础速度/准确率统计本地保存',
]

export const PRO_BOUNDARY_ITEMS: string[] = [
  `${dictionaries.length} 本全部考试、编程与专业词库全章节解锁`,
  '自然拼读逐块拆解与音标口诀对照',
  `全部 ${libraryArticles.length} 篇双语文章精读、全文朗读与粘贴自建文章`,
  '无限句子三阶段听写与每日间隔复习',
  '生词/熟词本、自定义词库导入与年度回顾海报',
]
