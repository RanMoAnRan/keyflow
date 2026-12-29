export type SyllableSegment = {
  text: string
  start: number
  end: number
  isWordPart: boolean
  wordGroup: number
  isStressed: boolean
}

export type PhonicsChunkKind =
  | 'vowel'
  | 'vowel_team'
  | 'r_controlled'
  | 'magic_e'
  | 'consonant_digraph'
  | 'consonant_blend'
  | 'suffix'
  | 'silent'
  | 'consonant'

export type PhonicsChunk = {
  text: string
  kind: PhonicsChunkKind
  ipa: string
  rule: string
}

const MAX_CACHE_SIZE = 500
const syllableCache = new Map<string, SyllableSegment[]>()
const phonicsCache = new Map<string, PhonicsChunk[]>()

function setCache<V>(cache: Map<string, V>, key: string, value: V) {
  if (cache.size >= MAX_CACHE_SIZE) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) {
      cache.delete(oldestKey)
    }
  }
  cache.set(key, value)
}

// High-frequency exceptions & academic words with exact canonical syllable boundaries
const SYLLABLE_EXCEPTIONS: Record<string, string[]> = {
  every: ['ev', 'ery'],
  family: ['fam', 'i', 'ly'],
  different: ['dif', 'fer', 'ent'],
  beautiful: ['beau', 'ti', 'ful'],
  explosive: ['ex', 'plo', 'sive'],
  numerous: ['nu', 'mer', 'ous'],
  cancel: ['can', 'cel'],
  about: ['a', 'bout'],
  idea: ['i', 'de', 'a'],
  science: ['sci', 'ence'],
  quiet: ['qui', 'et'],
  create: ['cre', 'ate'],
  people: ['peo', 'ple'],
  chocolate: ['choc', 'o', 'late'],
  comfortable: ['com', 'fort', 'a', 'ble'],
  vegetable: ['veg', 'e', 'ta', 'ble'],
  wednesday: ['wednes', 'day'],
  business: ['busi', 'ness'],
  knowledge: ['knowl', 'edge'],
  foreign: ['for', 'eign'],
  language: ['lan', 'guage'],
  machine: ['ma', 'chine'],
  technique: ['tech', 'nique'],
  schedule: ['sched', 'ule'],
  receive: ['re', 'ceive'],
  believe: ['be', 'lieve'],
  achieve: ['a', 'chieve'],
  because: ['be', 'cause'],
  around: ['a', 'round'],
  always: ['al', 'ways'],
  important: ['im', 'por', 'tant'],
  interesting: ['in', 'ter', 'est', 'ing'],
  environment: ['en', 'vi', 'ron', 'ment'],
  government: ['gov', 'ern', 'ment'],
  experience: ['ex', 'pe', 'ri', 'ence'],
  development: ['de', 'vel', 'op', 'ment'],
  information: ['in', 'for', 'ma', 'tion'],
  university: ['u', 'ni', 'ver', 'si', 'ty'],
  unprecedented: ['un', 'pre', 'ce', 'den', 'ted'],
  international: ['in', 'ter', 'na', 'tion', 'al'],
  communication: ['com', 'mu', 'ni', 'ca', 'tion'],
  organization: ['or', 'ga', 'ni', 'za', 'tion'],
  responsibility: ['re', 'spon', 'si', 'bil', 'i', 'ty'],
  opportunity: ['op', 'por', 'tu', 'ni', 'ty'],
  technology: ['tech', 'nol', 'o', 'gy'],
  available: ['a', 'vail', 'a', 'ble'],
  necessary: ['nec', 'es', 'sar', 'y'],
  especially: ['es', 'pe', 'cial', 'ly'],
  actually: ['ac', 'tu', 'al', 'ly'],
  probably: ['prob', 'a', 'bly'],
  usually: ['u', 'su', 'al', 'ly'],
  immediately: ['im', 'me', 'di', 'ate', 'ly'],
  definitely: ['def', 'i', 'nite', 'ly'],
  separate: ['sep', 'a', 'rate'],
  favorite: ['fa', 'vor', 'ite'],
  memory: ['mem', 'o', 'ry'],
  history: ['his', 'to', 'ry'],
  category: ['cat', 'e', 'go', 'ry'],
  library: ['li', 'brar', 'y'],
  ordinary: ['or', 'di', 'nar', 'y'],
  dictionary: ['dic', 'tion', 'ar', 'y'],
  secretary: ['sec', 're', 'tar', 'y'],
  february: ['feb', 'ru', 'ar', 'y'],
  january: ['jan', 'u', 'ar', 'y'],
  education: ['ed', 'u', 'ca', 'tion'],
  situation: ['sit', 'u', 'a', 'tion'],
  particular: ['par', 'tic', 'u', 'lar'],
  community: ['com', 'mu', 'ni', 'ty'],
  understand: ['un', 'der', 'stand'],
  remember: ['re', 'mem', 'ber'],
  consider: ['con', 'sid', 'er'],
  magazine: ['mag', 'a', 'zine'],
  calendar: ['cal', 'en', 'dar'],
  tomorrow: ['to', 'mor', 'row'],
  together: ['to', 'geth', 'er'],
  another: ['an', 'oth', 'er'],
  evening: ['eve', 'ning'],
  example: ['ex', 'am', 'ple'],
  possible: ['pos', 'si', 'ble'],
  problem: ['prob', 'lem'],
  student: ['stu', 'dent'],
  station: ['sta', 'tion'],
  water: ['wa', 'ter'],
  table: ['ta', 'ble'],
  apple: ['ap', 'ple'],
  simple: ['sim', 'ple'],
  candle: ['can', 'dle'],
  wanted: ['wan', 'ted'],
  needed: ['nee', 'ded'],
  question: ['ques', 'tion'],
  picture: ['pic', 'ture'],
  nature: ['na', 'ture'],
  future: ['fu', 'ture'],
  culture: ['cul', 'ture'],
  colonel: ['colo', 'nel'],
  queue: ['queue'],
  choir: ['choir'],
  surgeon: ['sur', 'geon'],
  pigeon: ['pi', 'geon'],
  dungeon: ['dun', 'geon'],
  gorgeous: ['gor', 'geous'],
  discourage: ['dis', 'cour', 'age'],
  encourage: ['en', 'cour', 'age'],
}

const VALID_ONSETS = new Set([
  'b',
  'c',
  'd',
  'f',
  'g',
  'h',
  'j',
  'k',
  'l',
  'm',
  'n',
  'p',
  'q',
  'r',
  's',
  't',
  'v',
  'w',
  'x',
  'y',
  'z',
  'bl',
  'br',
  'ch',
  'cl',
  'cr',
  'dr',
  'fl',
  'fr',
  'gh',
  'gl',
  'gr',
  'kn',
  'ph',
  'pl',
  'pr',
  'qu',
  'sc',
  'sh',
  'sk',
  'sl',
  'sm',
  'sn',
  'sp',
  'st',
  'sw',
  'th',
  'tr',
  'tw',
  'wh',
  'wr',
  'scr',
  'spl',
  'spr',
  'str',
  'thr',
  'sch',
  'shr',
])

const UNSPLITTABLE_DIGRAPHS = new Set(['ch', 'sh', 'th', 'ph', 'wh', 'ck', 'ng', 'qu', 'gh', 'kn', 'wr'])

const COMMON_SUFFIXES = [
  'cious',
  'tious',
  'tion',
  'sion',
  'ture',
  'sure',
  'ment',
  'ness',
  'less',
  'able',
  'ible',
  'ful',
  'ous',
  'ive',
  'ity',
  'ing',
]

const COMMON_PREFIXES = ['inter', 'under', 'over', 'dis', 'mis', 'pre', 'sub', 'con', 'com', 'pro', 'un', 're', 'ex']

const VOWEL_REGEX = /[aeiouy]/i

function isVowelChar(ch: string): boolean {
  return VOWEL_REGEX.test(ch)
}

/**
 * Find vowel nuclei (contiguous vowel letters treated as one nucleus) inside a lowercased English word,
 * excluding silent final 'e' (unless consonant+le) and silent '-ed' after consonants other than t/d.
 */
function findVowelNuclei(word: string): Array<{ start: number; end: number }> {
  const nuclei: Array<{ start: number; end: number }> = []
  let i = 0
  const len = word.length

  while (i < len) {
    // Treat 'qu' as consonant onset so 'u' doesn't create a fake vowel nucleus (e.g. 'quiet' -> qui·et)
    if (word[i] === 'q' && word[i + 1] === 'u') {
      i += 2
      continue
    }
    // Leading 'y' before a vowel acts as consonant
    if (word[i] === 'y' && i === 0 && i + 1 < len && isVowelChar(word[i + 1])) {
      i += 1
      continue
    }
    // 'y' between two vowels acts as consonant (e.g. 'player' -> play·er)
    if (word[i] === 'y' && i > 0 && i + 1 < len && isVowelChar(word[i - 1]) && isVowelChar(word[i + 1])) {
      i += 1
      continue
    }
    if (isVowelChar(word[i])) {
      const start = i
      while (i < len && isVowelChar(word[i])) {
        // Split rare vowel hiatus like 'ia' / 'io' / 'eo' only when needed; keep standard diphthongs together
        if (i > start) {
          const prev = word[i - 1]
          const curr = word[i]
          const pair = prev + curr
          if (pair === 'ea' && i + 1 < len && word[i + 1] === 't' && start > 0 && word[start - 1] === 'r') {
            // e.g. 'create' handled mostly by exception table
            break
          }
          if (pair === 'io' && word.slice(start - 1, i + 2) !== 'tio' && word.slice(start - 1, i + 2) !== 'sio') {
            // keep 'io' together inside -tion/-sion/-ious; split elsewhere like 'bi·o·lo·gy'
            const prev2 = word[start - 1] ?? ''
            const next1 = word[i + 1] ?? ''
            if (prev2 !== 't' && prev2 !== 's' && prev2 !== 'c' && next1 !== 'u') {
              break
            }
          }
          if (pair === 'eo' && i >= 2 && word.slice(0, start) !== 'p') {
            const beforeEo = word[start - 1] ?? ''
            if (beforeEo !== 'g' && beforeEo !== 'c') {
              break
            }
          }
          if (pair === 'ua' && word[start - 1] !== 'q' && i + 1 < len && word[i + 1] === 'l') {
            break
          }
        }
        i += 1
      }
      nuclei.push({ start, end: i })
    } else {
      i += 1
    }
  }

  if (nuclei.length <= 1) {
    return nuclei
  }

  // Handle silent final 'e' (unless word ends with consonant + 'le' like 'table')
  const last = nuclei[nuclei.length - 1]
  if (word.slice(last.start, last.end) === 'e' && last.end === len) {
    const beforeE = word[last.start - 1] ?? ''
    const beforeBeforeE = word[last.start - 2] ?? ''
    const isConsonantLe = beforeE === 'l' && beforeBeforeE !== '' && !isVowelChar(beforeBeforeE)
    if (!isConsonantLe) {
      nuclei.pop()
    }
  } else if (word.slice(last.start, last.end) === 'e' && last.end === len - 1 && word[len - 1] === 'd') {
    // Handle final '-ed': only a separate syllable after 't' or 'd'
    const beforeE = word[last.start - 1] ?? ''
    if (beforeE !== 't' && beforeE !== 'd') {
      nuclei.pop()
    }
  } else if (word.slice(last.start, last.end) === 'e' && last.end === len - 1 && word[len - 1] === 's') {
    // Handle final '-es': silent unless after sibilants (s, x, z, ch, sh, g, c) or consonant + 'le'
    const prev = word[last.start - 1] ?? ''
    const prev2 = word[last.start - 2] ?? ''
    const isSibilant =
      prev === 's' ||
      prev === 'x' ||
      prev === 'z' ||
      prev === 'c' ||
      prev === 'g' ||
      (prev === 'h' && (prev2 === 'c' || prev2 === 's')) ||
      (prev === 'l' && prev2 !== '' && !isVowelChar(prev2))
    if (!isSibilant) {
      nuclei.pop()
    }
  }

  return nuclei
}

function splitConsonantCluster(cluster: string): number {
  const len = cluster.length
  if (len <= 0) return 0
  if (len === 1) return 0 // V·CV (Maximal Onset)
  if (len === 2) {
    const lower = cluster.toLowerCase()
    if (UNSPLITTABLE_DIGRAPHS.has(lower) || (VALID_ONSETS.has(lower) && lower[0] !== lower[1])) {
      return 0
    }
    return 1 // VC·CV
  }
  // For 3+ consonants, keep the largest valid onset on the right without splitting digraphs
  for (let split = 1; split < len; split += 1) {
    const right = cluster.slice(split).toLowerCase()
    const boundaryPair = cluster.slice(split - 1, split + 1).toLowerCase()
    if (UNSPLITTABLE_DIGRAPHS.has(boundaryPair)) {
      continue
    }
    if (VALID_ONSETS.has(right)) {
      return split
    }
  }
  return Math.floor(len / 2)
}

function applyAffixSplits(word: string, rawSplits: Set<number>) {
  const lower = word.toLowerCase()
  for (const suffix of COMMON_SUFFIXES) {
    if (lower.endsWith(suffix) && lower.length >= suffix.length + 2) {
      const idx = lower.length - suffix.length
      const stem = lower.slice(0, idx)
      if (VOWEL_REGEX.test(stem)) {
        // Preserve digraphs across boundary (e.g. 'catching' -> catch·ing)
        if (!(lower[idx - 1] === 'h' && (lower[idx - 2] === 'c' || lower[idx - 2] === 's')) || suffix === 'ing') {
          rawSplits.add(idx)
          break
        }
      }
    }
  }
  for (const prefix of COMMON_PREFIXES) {
    if (lower.startsWith(prefix) && lower.length >= prefix.length + 3) {
      const rest = lower.slice(prefix.length)
      if (VOWEL_REGEX.test(rest) && !['re', 'un', 'ex'].includes(prefix)) {
        rawSplits.add(prefix.length)
        break
      }
      if (['un', 're', 'ex'].includes(prefix) && rest.length >= 4 && VOWEL_REGEX.test(rest)) {
        // Avoid false split on words like 'under'/'union'/'read'/'exit'
        if (prefix === 'un' && /^d|^i/.test(rest) && lower !== 'undone') continue
        if (prefix === 're' && /^a|^e|^i|^o|^u/.test(rest) && !rest.startsWith('enter') && !rest.startsWith('open')) continue
        rawSplits.add(prefix.length)
        break
      }
    }
  }
}

function splitSingleEnglishWord(rawWord: string): string[] {
  const lower = rawWord.toLowerCase()
  if (lower.length <= 3) {
    return [rawWord]
  }
  const exception = SYLLABLE_EXCEPTIONS[lower]
  if (exception) {
    let cursor = 0
    return exception.map((part) => {
      const slice = rawWord.slice(cursor, cursor + part.length)
      cursor += part.length
      return slice
    })
  }

  const nuclei = findVowelNuclei(lower)
  if (nuclei.length <= 1) {
    return [rawWord]
  }

  const splitPoints = new Set<number>()

  for (let i = 0; i < nuclei.length - 1; i += 1) {
    const left = nuclei[i]
    const right = nuclei[i + 1]
    const cluster = lower.slice(left.end, right.start)

    // Handle consonant + 'le' endings (e.g. ta·ble, tack·le, ap·ple)
    if (i === nuclei.length - 2 && lower.endsWith('le') && right.end === lower.length && cluster.length >= 1) {
      if (lower.endsWith('ckle')) {
        splitPoints.add(lower.length - 2)
      } else {
        splitPoints.add(lower.length - 3)
      }
      continue
    }

    const offset = splitConsonantCluster(cluster)
    const cut = left.end + offset
    if (cut > 0 && cut < lower.length) {
      splitPoints.add(cut)
    }
  }

  applyAffixSplits(rawWord, splitPoints)

  // Ensure every resulting syllable contains at least one vowel (merge stray consonant-only fragments)
  const sorted = Array.from(splitPoints)
    .filter((p) => p > 0 && p < rawWord.length)
    .sort((a, b) => a - b)

  const parts: string[] = []
  let prev = 0
  for (const pt of sorted) {
    if (pt > prev) {
      parts.push(rawWord.slice(prev, pt))
      prev = pt
    }
  }
  if (prev < rawWord.length) {
    parts.push(rawWord.slice(prev))
  }

  // Merge fragments that lack a vowel nucleus (unless consonant+le suffix)
  const merged: string[] = []
  for (const part of parts) {
    const hasVowel = VOWEL_REGEX.test(part)
    if (!hasVowel && merged.length > 0) {
      merged[merged.length - 1] += part
    } else if (!hasVowel && merged.length === 0 && parts.length > 1) {
      // Will be prepended to next chunk
      merged.push(part)
    } else if (merged.length === 1 && !VOWEL_REGEX.test(merged[0])) {
      merged[0] += part
    } else {
      merged.push(part)
    }
  }

  // Guard against accidental single-letter trailing consonant fragment
  if (merged.length > 1 && merged[merged.length - 1].length === 1 && !VOWEL_REGEX.test(merged[merged.length - 1])) {
    const tail = merged.pop()
    if (tail) {
      merged[merged.length - 1] += tail
    }
  }

  return merged.length > 0 ? merged : [rawWord]
}

const IPA_VOWEL_REGEX = /[iɪeɛæaɑɒɔoʊuʌɜəɚɝ]+/g

function resolvePrimaryStressIndex(ipa: string | undefined, syllableCount: number): number {
  if (!ipa || syllableCount <= 1) return -1
  const firstVariant = ipa.split(/[;,]/)[0]?.replace(/\//g, '').trim() ?? ''
  const stressPos = firstVariant.search(/['ˈ]/)
  if (stressPos < 0) return -1
  const before = firstVariant.slice(0, stressPos)
  const vowelMatches = before.match(IPA_VOWEL_REGEX)
  const index = vowelMatches ? vowelMatches.length : 0
  if (index >= 0 && index < syllableCount) {
    return index
  }
  return -1
}

export function analyzeWordSyllables(displayWord: string, ipa?: string): SyllableSegment[] {
  if (!displayWord) return []
  const cacheKey = `${displayWord}__${ipa ?? ''}`
  const cached = syllableCache.get(cacheKey)
  if (cached) return cached

  const segments: SyllableSegment[] = []
  const tokenRegex = /[A-Za-z]+|[^A-Za-z]+/g
  const tokens = displayWord.match(tokenRegex) ?? []
  const isSingleWord = tokens.filter((t) => /^[A-Za-z]+$/.test(t)).length === 1

  let cursor = 0
  let wordGroup = 0

  for (const token of tokens) {
    if (/^[A-Za-z]+$/.test(token)) {
      const syllables = splitSingleEnglishWord(token)
      const stressedIdx = isSingleWord ? resolvePrimaryStressIndex(ipa, syllables.length) : -1

      syllables.forEach((syl, idx) => {
        const start = cursor
        const end = cursor + syl.length
        segments.push({
          text: syl,
          start,
          end,
          isWordPart: true,
          wordGroup,
          isStressed: idx === stressedIdx,
        })
        cursor = end
      })
      wordGroup += 1
    } else {
      const start = cursor
      const end = cursor + token.length
      segments.push({
        text: token,
        start,
        end,
        isWordPart: false,
        wordGroup: -1,
        isStressed: false,
      })
      cursor = end
    }
  }

  setCache(syllableCache, cacheKey, segments)
  return segments
}

// ============================================================================
// Natural Phonics Breakdown Engine (PRO feature)
// ============================================================================

type PhonicsRuleDef = {
  pattern: string
  kind: PhonicsChunkKind
  ipa: string
  rule: string
  wordStartOnly?: boolean
  wordEndOnly?: boolean
}

const PHONICS_RULES: PhonicsRuleDef[] = [
  // Multi-letter fixed suffixes & trigraphs (longest first)
  { pattern: 'cious', kind: 'suffix', ipa: '/ʃəs/', rule: 'cious：高频形容词后缀，常读 /ʃəs/', wordEndOnly: true },
  { pattern: 'tious', kind: 'suffix', ipa: '/ʃəs/', rule: 'tious：高频形容词后缀，常读 /ʃəs/', wordEndOnly: true },
  { pattern: 'eigh', kind: 'vowel_team', ipa: '/eɪ/', rule: 'eigh：固定字母组，常读双元音 /eɪ/（如 eight）' },
  { pattern: 'ough', kind: 'vowel_team', ipa: '/ɔː/', rule: 'ough：常见多音组合（如 thought / though）' },
  { pattern: 'eau', kind: 'vowel_team', ipa: '/juː/', rule: 'eau：三元音组合，常读 /juː/ 或 /oʊ/（如 beautiful）' },
  { pattern: 'tion', kind: 'suffix', ipa: '/ʃən/', rule: 'tion：高频名词后缀，固定读 /ʃən/', wordEndOnly: true },
  { pattern: 'sion', kind: 'suffix', ipa: '/ʒən/', rule: 'sion：高频名词后缀，常读 /ʒən/ 或 /ʃən/', wordEndOnly: true },
  { pattern: 'ture', kind: 'suffix', ipa: '/tʃər/', rule: 'ture：常见名词后缀，常读 /tʃər/（如 nature）', wordEndOnly: true },
  { pattern: 'sure', kind: 'suffix', ipa: '/ʒər/', rule: 'sure：常见后缀，常读 /ʒər/ 或 /ʃər/', wordEndOnly: true },
  {
    pattern: 'geon',
    kind: 'suffix',
    ipa: '/dʒən/',
    rule: 'geon：常见名词结尾，e 软化 g 读 /dʒ/，整段读 /dʒən/（如 surgeon）',
    wordEndOnly: true,
  },
  { pattern: 'geous', kind: 'suffix', ipa: '/dʒəs/', rule: 'geous：形容词结尾，读 /dʒəs/（如 gorgeous）', wordEndOnly: true },
  { pattern: 'ment', kind: 'suffix', ipa: '/mənt/', rule: 'ment：高频名词后缀，常读弱音 /mənt/', wordEndOnly: true },
  { pattern: 'ness', kind: 'suffix', ipa: '/nəs/', rule: 'ness：名词后缀，表状态，常读 /nəs/', wordEndOnly: true },
  { pattern: 'less', kind: 'suffix', ipa: '/ləs/', rule: 'less：否定形容词后缀，表“无…”，读 /ləs/', wordEndOnly: true },
  { pattern: 'able', kind: 'suffix', ipa: '/əbəl/', rule: 'able：形容词后缀，表“可…的”，读 /əbəl/', wordEndOnly: true },
  { pattern: 'ible', kind: 'suffix', ipa: '/əbəl/', rule: 'ible：形容词后缀，表“可…的”，读 /əbəl/', wordEndOnly: true },
  { pattern: 'ful', kind: 'suffix', ipa: '/fʊl/', rule: 'ful：形容词后缀，表“充满…”，常读 /fʊl/', wordEndOnly: true },
  { pattern: 'ous', kind: 'suffix', ipa: '/əs/', rule: 'ous：形容词后缀，词尾常弱读 /əs/', wordEndOnly: true },
  { pattern: 'ive', kind: 'suffix', ipa: '/ɪv/', rule: 'ive：形容词后缀，词尾 e 不发音，常读 /ɪv/', wordEndOnly: true },
  { pattern: 'igh', kind: 'vowel_team', ipa: '/aɪ/', rule: 'igh：gh 不发音，i 读长音 /aɪ/（如 high）' },
  { pattern: 'dge', kind: 'consonant_digraph', ipa: '/dʒ/', rule: 'dge：短元音后常用，固定读 /dʒ/（如 bridge）' },
  { pattern: 'tch', kind: 'consonant_digraph', ipa: '/tʃ/', rule: 'tch：短元音后常用，固定读 /tʃ/（如 watch）' },
  { pattern: 'air', kind: 'r_controlled', ipa: '/er/', rule: 'air：R 控元音组合，读 /er/（如 hair）' },
  { pattern: 'ear', kind: 'r_controlled', ipa: '/ɪr/', rule: 'ear：R 控元音组合，常读 /ɪr/ 或 /er/' },
  { pattern: 'eer', kind: 'r_controlled', ipa: '/ɪr/', rule: 'eer：R 控元音组合，常读 /ɪr/（如 deer）' },
  { pattern: 'ore', kind: 'r_controlled', ipa: '/ɔːr/', rule: 'ore：R 控元音组合，常读 /ɔːr/（如 more）' },
  { pattern: 'oor', kind: 'r_controlled', ipa: '/ɔːr/', rule: 'oor：R 控元音组合，常读 /ɔːr/（如 door）' },
  { pattern: 'our', kind: 'r_controlled', ipa: '/aʊər/', rule: 'our：常见组合，常读 /aʊər/ 或 /ɔːr/' },
  { pattern: 'all', kind: 'vowel_team', ipa: '/ɔːl/', rule: 'all：固定字母组，a 常读长音 /ɔː/（如 call）' },
  { pattern: 'alk', kind: 'vowel_team', ipa: '/ɔːk/', rule: 'alk：l 不发音，常读 /ɔːk/（如 talk）' },
  { pattern: 'str', kind: 'consonant_blend', ipa: '/str/', rule: 'str：三辅音连缀，依次滑读 /s-t-r/', wordStartOnly: true },
  { pattern: 'spr', kind: 'consonant_blend', ipa: '/spr/', rule: 'spr：三辅音连缀，依次滑读 /s-p-r/', wordStartOnly: true },
  { pattern: 'spl', kind: 'consonant_blend', ipa: '/spl/', rule: 'spl：三辅音连缀，依次滑读 /s-p-l/', wordStartOnly: true },
  { pattern: 'scr', kind: 'consonant_blend', ipa: '/skr/', rule: 'scr：三辅音连缀，依次滑读 /s-k-r/', wordStartOnly: true },
  { pattern: 'thr', kind: 'consonant_blend', ipa: '/θr/', rule: 'thr：辅音连缀，th + r 滑读 /θr/', wordStartOnly: true },

  // Digraphs & R-controlled vowels
  { pattern: 'ar', kind: 'r_controlled', ipa: '/ɑːr/', rule: 'ar：R 控元音，重读常读 /ɑːr/（如 car）' },
  { pattern: 'er', kind: 'r_controlled', ipa: '/ər/', rule: 'er：R 控元音，词尾常弱读 /ər/（如 water）' },
  { pattern: 'ir', kind: 'r_controlled', ipa: '/ɜːr/', rule: 'ir：R 控元音，常读卷舌 /ɜːr/（如 bird）' },
  { pattern: 'or', kind: 'r_controlled', ipa: '/ɔːr/', rule: 'or：R 控元音，重读常读 /ɔːr/（如 fork）' },
  { pattern: 'ur', kind: 'r_controlled', ipa: '/ɜːr/', rule: 'ur：R 控元音，常读卷舌 /ɜːr/（如 turn）' },
  { pattern: 'ee', kind: 'vowel_team', ipa: '/iː/', rule: 'ee：双元音字母组，固定读长音 /iː/（如 see）' },
  { pattern: 'ea', kind: 'vowel_team', ipa: '/iː/', rule: 'ea：常见元音组合，多读 /iː/，有时读 /e/' },
  { pattern: 'ai', kind: 'vowel_team', ipa: '/eɪ/', rule: 'ai：元音组合，常在词中读 /eɪ/（如 rain）' },
  { pattern: 'ay', kind: 'vowel_team', ipa: '/eɪ/', rule: 'ay：元音组合，常在词尾读 /eɪ/（如 day）' },
  { pattern: 'oa', kind: 'vowel_team', ipa: '/oʊ/', rule: 'oa：元音组合，常读 /oʊ/（如 boat）' },
  { pattern: 'oo', kind: 'vowel_team', ipa: '/uː/', rule: 'oo：常见组合，多读长 /uː/ 或短 /ʊ/' },
  { pattern: 'ou', kind: 'vowel_team', ipa: '/aʊ/', rule: 'ou：元音组合，常读双元音 /aʊ/（如 out）' },
  { pattern: 'ow', kind: 'vowel_team', ipa: '/aʊ/', rule: 'ow：元音组合，常读 /aʊ/ 或 /oʊ/' },
  { pattern: 'oi', kind: 'vowel_team', ipa: '/ɔɪ/', rule: 'oi：双元音组合，常在词中读 /ɔɪ/（如 coin）' },
  { pattern: 'oy', kind: 'vowel_team', ipa: '/ɔɪ/', rule: 'oy：双元音组合，常在词尾读 /ɔɪ/（如 boy）' },
  { pattern: 'au', kind: 'vowel_team', ipa: '/ɔː/', rule: 'au：元音组合，常读 /ɔː/（如 pause）' },
  { pattern: 'aw', kind: 'vowel_team', ipa: '/ɔː/', rule: 'aw：元音组合，常读 /ɔː/（如 saw）' },
  { pattern: 'eu', kind: 'vowel_team', ipa: '/juː/', rule: 'eu：元音组合，常读 /juː/ 或 /uː/' },
  { pattern: 'ew', kind: 'vowel_team', ipa: '/uː/', rule: 'ew：元音组合，常读 /uː/ 或 /juː/（如 new）' },
  { pattern: 'ie', kind: 'vowel_team', ipa: '/iː/', rule: 'ie：元音组合，常读 /iː/ 或 /aɪ/' },
  { pattern: 'ei', kind: 'vowel_team', ipa: '/eɪ/', rule: 'ei：元音组合，常读 /eɪ/ 或 /iː/' },
  { pattern: 'ey', kind: 'vowel_team', ipa: '/eɪ/', rule: 'ey：词尾常见，常读 /i/ 或 /eɪ/' },
  { pattern: 'ue', kind: 'vowel_team', ipa: '/uː/', rule: 'ue：元音组合，常读 /uː/（如 blue）' },
  { pattern: 'ui', kind: 'vowel_team', ipa: '/uː/', rule: 'ui：元音组合，常读 /uː/（如 fruit）' },
  { pattern: 'sh', kind: 'consonant_digraph', ipa: '/ʃ/', rule: 'sh：二合辅音，固定读 /ʃ/（如 ship）' },
  { pattern: 'ch', kind: 'consonant_digraph', ipa: '/tʃ/', rule: 'ch：二合辅音，常读 /tʃ/（如 chair）' },
  { pattern: 'th', kind: 'consonant_digraph', ipa: '/θ/', rule: 'th：咬舌音，清音 /θ/ 或浊音 /ð/' },
  { pattern: 'ph', kind: 'consonant_digraph', ipa: '/f/', rule: 'ph：二合辅音，固定读 /f/（如 phone）' },
  { pattern: 'wh', kind: 'consonant_digraph', ipa: '/w/', rule: 'wh：常读 /w/，在 o 前常读 /h/' },
  { pattern: 'ck', kind: 'consonant_digraph', ipa: '/k/', rule: 'ck：短元音后常用，固定读 /k/（如 back）' },
  { pattern: 'ng', kind: 'consonant_digraph', ipa: '/ŋ/', rule: 'ng：鼻音组合，读 /ŋ/（如 ring）' },
  { pattern: 'nk', kind: 'consonant_digraph', ipa: '/ŋk/', rule: 'nk：鼻音组合，读 /ŋk/（如 bank）' },
  { pattern: 'qu', kind: 'consonant_digraph', ipa: '/kw/', rule: 'qu：固定搭配，常读 /kw/（如 quick）' },
  { pattern: 'bl', kind: 'consonant_blend', ipa: '/bl/', rule: 'bl：辅音连缀，滑读 /b-l/' },
  { pattern: 'br', kind: 'consonant_blend', ipa: '/br/', rule: 'br：辅音连缀，滑读 /b-r/' },
  { pattern: 'cl', kind: 'consonant_blend', ipa: '/kl/', rule: 'cl：辅音连缀，滑读 /k-l/' },
  { pattern: 'cr', kind: 'consonant_blend', ipa: '/kr/', rule: 'cr：辅音连缀，滑读 /k-r/' },
  { pattern: 'dr', kind: 'consonant_blend', ipa: '/dr/', rule: 'dr：辅音连缀，滑读 /d-r/' },
  { pattern: 'fl', kind: 'consonant_blend', ipa: '/fl/', rule: 'fl：辅音连缀，滑读 /f-l/' },
  { pattern: 'fr', kind: 'consonant_blend', ipa: '/fr/', rule: 'fr：辅音连缀，滑读 /f-r/' },
  { pattern: 'gl', kind: 'consonant_blend', ipa: '/gl/', rule: 'gl：辅音连缀，滑读 /g-l/' },
  { pattern: 'gr', kind: 'consonant_blend', ipa: '/gr/', rule: 'gr：辅音连缀，滑读 /g-r/' },
  { pattern: 'pl', kind: 'consonant_blend', ipa: '/pl/', rule: 'pl：辅音连缀，滑读 /p-l/' },
  { pattern: 'pr', kind: 'consonant_blend', ipa: '/pr/', rule: 'pr：辅音连缀，滑读 /p-r/' },
  { pattern: 'sc', kind: 'consonant_blend', ipa: '/sk/', rule: 'sc：在 a/o/u 前读 /sk/，在 e/i 前读 /s/' },
  { pattern: 'sk', kind: 'consonant_blend', ipa: '/sk/', rule: 'sk：辅音连缀，滑读 /s-k/' },
  { pattern: 'sl', kind: 'consonant_blend', ipa: '/sl/', rule: 'sl：辅音连缀，滑读 /s-l/' },
  { pattern: 'sm', kind: 'consonant_blend', ipa: '/sm/', rule: 'sm：辅音连缀，滑读 /s-m/' },
  { pattern: 'sn', kind: 'consonant_blend', ipa: '/sn/', rule: 'sn：辅音连缀，滑读 /s-n/' },
  { pattern: 'sp', kind: 'consonant_blend', ipa: '/sp/', rule: 'sp：辅音连缀，滑读 /s-p/' },
  { pattern: 'st', kind: 'consonant_blend', ipa: '/st/', rule: 'st：辅音连缀，滑读 /s-t/' },
  { pattern: 'sw', kind: 'consonant_blend', ipa: '/sw/', rule: 'sw：辅音连缀，滑读 /s-w/' },
  { pattern: 'tr', kind: 'consonant_blend', ipa: '/tr/', rule: 'tr：辅音连缀，滑读 /t-r/' },
  { pattern: 'tw', kind: 'consonant_blend', ipa: '/tw/', rule: 'tw：辅音连缀，滑读 /t-w/' },
]

const MAGIC_E_IPA: Record<string, string> = {
  a: '/eɪ/',
  e: '/iː/',
  i: '/aɪ/',
  o: '/oʊ/',
  u: '/juː/',
}

const SHORT_VOWEL_IPA: Record<string, string> = {
  a: '/æ/',
  e: '/e/',
  i: '/ɪ/',
  o: '/ɒ/',
  u: '/ʌ/',
}

const OPEN_VOWEL_IPA: Record<string, string> = {
  a: '/eɪ/',
  e: '/iː/',
  i: '/aɪ/',
  o: '/oʊ/',
  u: '/juː/',
}

const CONSONANT_IPA: Record<string, string> = {
  b: '/b/',
  c: '/k/',
  d: '/d/',
  f: '/f/',
  g: '/g/',
  h: '/h/',
  j: '/dʒ/',
  k: '/k/',
  l: '/l/',
  m: '/m/',
  n: '/n/',
  p: '/p/',
  q: '/k/',
  r: '/r/',
  s: '/s/',
  t: '/t/',
  v: '/v/',
  w: '/w/',
  x: '/ks/',
  y: '/j/',
  z: '/z/',
}

const SILENT_ONSETS: Record<string, { silent: string; voiced: string; ipa: string; rule: string }> = {
  kn: { silent: 'k', voiced: 'n', ipa: '/n/', rule: '词首 kn 组合：k 静音不发音，只读 /n/（如 knight）' },
  wr: { silent: 'w', voiced: 'r', ipa: '/r/', rule: '词首 wr 组合：w 静音不发音，只读 /r/（如 write）' },
  gn: { silent: 'g', voiced: 'n', ipa: '/n/', rule: '词首 gn 组合：g 静音不发音，只读 /n/（如 gnome）' },
  ps: { silent: 'p', voiced: 's', ipa: '/s/', rule: '词首 ps 组合：p 静音不发音，只读 /s/（如 psychology）' },
}

function calibrateWithIpa(chunks: PhonicsChunk[], ipa?: string) {
  if (!ipa) return
  const clean = ipa.split(/[;,]/)[0]?.replace(/\//g, '').trim() ?? ''
  if (!clean) return

  for (const chunk of chunks) {
    const lower = chunk.text.toLowerCase()
    if (lower === 'oo') {
      if (clean.includes('ʊ') && !clean.includes('uː') && !clean.includes('u')) {
        chunk.ipa = '/ʊ/'
        chunk.rule = 'oo：本词读短元音 /ʊ/（如 book）'
      } else if (clean.includes('u')) {
        chunk.ipa = '/uː/'
        chunk.rule = 'oo：本词读长元音 /uː/（如 moon）'
      }
    } else if (lower === 'ea') {
      if (clean.includes('i')) {
        chunk.ipa = '/iː/'
        chunk.rule = 'ea：本词读长音 /iː/（如 read）'
      } else if (clean.includes('ɛ') || clean.includes('e')) {
        chunk.ipa = '/e/'
        chunk.rule = 'ea：本词读短音 /e/（如 bread）'
      }
    } else if (lower === 'th') {
      if (clean.includes('ð') && !clean.includes('θ')) {
        chunk.ipa = '/ð/'
        chunk.rule = 'th：本词发浊咬舌音 /ð/（声带振动，如 this）'
      } else if (clean.includes('θ')) {
        chunk.ipa = '/θ/'
        chunk.rule = 'th：本词发清咬舌音 /θ/（气流轻出，如 think）'
      }
    } else if (lower === 'ow') {
      if ((clean.includes('oʊ') || clean.includes('əu') || clean.includes('o')) && !clean.includes('aʊ')) {
        chunk.ipa = '/oʊ/'
        chunk.rule = 'ow：本词读双元音 /oʊ/（如 snow）'
      } else if (clean.includes('aʊ')) {
        chunk.ipa = '/aʊ/'
        chunk.rule = 'ow：本词读双元音 /aʊ/（如 cow）'
      }
    } else if (lower === 'sion') {
      if (clean.includes('ʃən') && !clean.includes('ʒən')) {
        chunk.ipa = '/ʃən/'
        chunk.rule = 'sion：本词读 /ʃən/（如 mission）'
      } else if (clean.includes('ʒən')) {
        chunk.ipa = '/ʒən/'
        chunk.rule = 'sion：本词读 /ʒən/（如 vision）'
      }
    }
  }
}

function breakdownSingleWordPhonics(rawWord: string, ipa?: string): PhonicsChunk[] {
  const lower = rawWord.toLowerCase()
  const len = lower.length
  if (len === 0) return []

  // Identify open-syllable boundaries so single vowels can indicate long/short tendency
  const syllables = splitSingleEnglishWord(rawWord)
  const openVowelIndices = new Set<number>()
  if (syllables.length > 1) {
    let cursor = 0
    for (let s = 0; s < syllables.length - 1; s += 1) {
      const syl = syllables[s].toLowerCase()
      const lastChar = syl[syl.length - 1]
      if (isVowelChar(lastChar) && lastChar !== 'y') {
        openVowelIndices.add(cursor + syl.length - 1)
      }
      cursor += syl.length
    }
  }

  // Detect Magic-E pattern at the end of word: V + single consonant (not r/w/y/x) + 'e'
  const magicEVowelIndex = (() => {
    if (len < 4 || lower[len - 1] !== 'e') return -1
    if (lower.endsWith('ive') || lower.endsWith('ure') || lower.endsWith('sure') || lower.endsWith('able') || lower.endsWith('ible')) {
      return -1
    }
    const mid = lower[len - 2]
    const v = lower[len - 3]
    const beforeV = lower[len - 4] ?? ''
    if (!isVowelChar(mid) && !['r', 'w', 'y', 'x'].includes(mid) && 'aeiou'.includes(v) && !isVowelChar(beforeV)) {
      return len - 3
    }
    return -1
  })()

  const chunks: PhonicsChunk[] = []
  let i = 0

  while (i < len) {
    // 1. Silent initial digraphs (kn, wr, gn, ps)
    if (i === 0 && len >= 3) {
      const prefix2 = lower.slice(0, 2)
      const silentInit = SILENT_ONSETS[prefix2]
      if (silentInit) {
        chunks.push({
          text: rawWord.slice(0, 1),
          kind: 'silent',
          ipa: '静音',
          rule: silentInit.rule,
        })
        chunks.push({
          text: rawWord.slice(1, 2),
          kind: 'consonant_digraph',
          ipa: silentInit.ipa,
          rule: silentInit.rule,
        })
        i = 2
        continue
      }
    }

    // 2. Silent final 'mb' (e.g. climb, lamb, comb)
    if (i === len - 2 && lower.slice(i) === 'mb') {
      chunks.push({ text: rawWord.slice(i, i + 1), kind: 'consonant', ipa: '/m/', rule: 'm：发鼻音 /m/' })
      chunks.push({ text: rawWord.slice(i + 1, i + 2), kind: 'silent', ipa: '静音', rule: '词尾 mb 组合：b 静音不发音（如 climb）' })
      i += 2
      continue
    }

    // 3. Magic-E vowel & silent final 'e'
    if (i === magicEVowelIndex) {
      const ch = lower[i]
      chunks.push({
        text: rawWord[i],
        kind: 'magic_e',
        ipa: MAGIC_E_IPA[ch] ?? '',
        rule: `魔法 e 结构（${ch}_e）：词尾 e 不发音，${ch} 读字母本身长音 ${MAGIC_E_IPA[ch] ?? ''}`,
      })
      i += 1
      continue
    }
    if (magicEVowelIndex >= 0 && i === len - 1 && lower[i] === 'e') {
      chunks.push({
        text: rawWord[i],
        kind: 'silent',
        ipa: '静音',
        rule: '魔法 e：词尾 e 不发音，提示前面元音读长音',
      })
      i += 1
      continue
    }

    // 4. Longest matching phonics rule
    let matched: PhonicsRuleDef | null = null
    for (const rule of PHONICS_RULES) {
      const plen = rule.pattern.length
      if (i + plen > len) continue
      if (rule.wordStartOnly && i !== 0) continue
      if (rule.wordEndOnly && i + plen !== len) continue
      if (lower.slice(i, i + plen) === rule.pattern) {
        matched = rule
        break
      }
    }

    if (matched) {
      const plen = matched.pattern.length
      chunks.push({
        text: rawWord.slice(i, i + plen),
        kind: matched.kind,
        ipa: matched.ipa,
        rule: matched.rule,
      })
      i += plen
      continue
    }

    // 5. Single letter vowel / consonant (with soft c/g & final y rules)
    const ch = lower[i]
    const next = lower[i + 1] ?? ''
    if (ch === 'c' && (next === 'e' || next === 'i' || next === 'y')) {
      chunks.push({
        text: rawWord[i],
        kind: 'consonant',
        ipa: '/s/',
        rule: '软 c：在 e / i / y 前常读 /s/（如 city, cancel）',
      })
    } else if (ch === 'g' && (next === 'e' || next === 'i' || next === 'y')) {
      chunks.push({
        text: rawWord[i],
        kind: 'consonant',
        ipa: '/dʒ/',
        rule: '软 g：在 e / i / y 前常读 /dʒ/（如 age, gym）',
      })
    } else if (ch === 'y' && i === len - 1 && len >= 2) {
      const isMono = syllables.length <= 1
      chunks.push({
        text: rawWord[i],
        kind: 'vowel',
        ipa: isMono ? '/aɪ/' : '/i/',
        rule: isMono ? '词尾 y（单音节）：常读长音 /aɪ/（如 sky）' : '词尾 y（多音节）：常读轻音 /i/（如 happy）',
      })
    } else if ('aeiou'.includes(ch)) {
      const isOpen = openVowelIndices.has(i)
      const vowelIpa = isOpen ? OPEN_VOWEL_IPA[ch] : SHORT_VOWEL_IPA[ch]
      chunks.push({
        text: rawWord[i],
        kind: 'vowel',
        ipa: vowelIpa,
        rule: isOpen
          ? `开音节元音 ${ch}：音节结尾直接发音，常读长音 ${vowelIpa}`
          : `闭音节元音 ${ch}：被辅音夹住时常读短音 ${vowelIpa}（非重读时可能弱读 /ə/）`,
      })
    } else if (i === len - 1 && ch === 'e' && len >= 4 && syllables.length <= 1) {
      chunks.push({
        text: rawWord[i],
        kind: 'silent',
        ipa: '静音',
        rule: '词尾 e 通常不发音',
      })
    } else {
      const ipaVal = CONSONANT_IPA[ch] ?? ''
      chunks.push({
        text: rawWord[i],
        kind: 'consonant',
        ipa: ipaVal,
        rule: ipaVal ? `单辅音 ${ch}：常规发音 ${ipaVal}` : `字母 ${ch}`,
      })
    }
    i += 1
  }

  calibrateWithIpa(chunks, ipa)
  return chunks
}

export function analyzeWordPhonics(wordName: string, ipa?: string): PhonicsChunk[] {
  const cleaned = wordName.trim()
  if (!cleaned) return []
  const words = cleaned.split(/\s+/).filter((w) => /^[A-Za-z]+$/.test(w))
  if (words.length === 0 || words.length > 2) return []

  const cacheKey = `${cleaned}__${ipa ?? ''}`
  const cached = phonicsCache.get(cacheKey)
  if (cached) return cached

  const result: PhonicsChunk[] = []
  words.forEach((w, idx) => {
    if (idx > 0) {
      result.push({ text: '·', kind: 'silent', ipa: '', rule: '词间分隔' })
    }
    result.push(...breakdownSingleWordPhonics(w, words.length === 1 ? ipa : undefined))
  })

  setCache(phonicsCache, cacheKey, result)
  return result
}
