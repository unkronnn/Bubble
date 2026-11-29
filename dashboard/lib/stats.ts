export type SlotValue = number | 'piala'

export interface SpinRow {
  spin: number
  slot: SlotValue
  note: string
}

export interface RoomData {
  id: string
  file: string
  label: string
  updatedAt: string
  spins: SpinRow[]
}

export type ExpertId =
  | 'uniform'
  | 'bayes_global'
  | 'ewma_med'
  | 'short_burst'
  | 'wheel_sector'
  | 'hawkes_recency'
  | 'markov1'

export type StrategyMode =
  | 'hedge'
  | 'hedge_selective'
  | 'locked'
  | 'bayes_global'
  | 'ewma_med'
  | 'short_burst'
  | 'wheel_sector'
  | 'hawkes_recency'
  | 'markov1'
  | 'cold'

export const ALL_SLOTS: SlotValue[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 'piala']
export const NUMBERS: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
export const BASELINE_RANDOM_13 = 5 / 13
export const BASELINE_COVERED_13 = 6 / 13
export const BASELINE_RANDOM_12 = 5 / 12

const SLOT_INDEX: Record<string, number> = Object.fromEntries(
  ALL_SLOTS.map((s, idx) => [String(s), idx]),
)

export const EXPERT_META: { id: ExpertId; label: string; desc: string }[] = [
  { id: 'uniform', label: 'Uniform Prior (1/13)', desc: 'Jangkar acak murni untuk mendeteksi meja tanpa sinyal' },
  { id: 'wheel_sector', label: 'Wheel-Sector Kernel', desc: 'Klaster tetangga melingkar roda 13-slot (+/-1 & +/-2)' },
  { id: 'hawkes_recency', label: 'Hawkes-v2 & Pecah Echo', desc: 'Lift multiplikatif repeat, tetangga +/-1, lag-2, dan pecah' },
  { id: 'short_burst', label: 'Short-Burst (12 Spin)', desc: 'Jendela keras 12 spin terakhir agar cepat buang angka mati' },
  { id: 'bayes_global', label: 'Bayes Global (+Pecah)', desc: 'Bias frekuensi permanen + bukti bonus angka pecah Piala' },
  { id: 'ewma_med', label: 'EWMA Medium (gamma 0.95)', desc: 'Peluruhan sedang (half-life ~13.5 spin) + bukti pecah' },
  { id: 'markov1', label: 'Markov-1 Smoothed', desc: 'Transisi 1 langkah (A ke B) dengan shrinkage Bayesian' },
]

const EXPERT_IDS: ExpertId[] = EXPERT_META.map((e) => e.id)

export function parsePecahNumbers(note: string | undefined): number[] {
  if (!note) return []
  const trimmed = note.trim().toLowerCase()
  if (!trimmed.startsWith('pecah_')) return []
  return trimmed
    .slice(6)
    .split('_')
    .map((tok) => Number(tok))
    .filter((v) => Number.isInteger(v) && v >= 1 && v <= 12)
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return function next() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const LOG_FACT_CACHE = [0]
function getLogFact(n: number): number {
  while (LOG_FACT_CACHE.length <= n) {
    const k = LOG_FACT_CACHE.length
    LOG_FACT_CACHE.push(LOG_FACT_CACHE[k - 1] + Math.log(k))
  }
  return LOG_FACT_CACHE[n]
}

export function binomPmf(n: number, k: number, p: number): number {
  if (k < 0 || k > n) return 0
  if (p <= 0) return k === 0 ? 1 : 0
  if (p >= 1) return k === n ? 1 : 0
  const logComb = getLogFact(n) - getLogFact(k) - getLogFact(n - k)
  return Math.exp(logComb + k * Math.log(p) + (n - k) * Math.log(1 - p))
}

export function binomUpperTail(n: number, k: number, p: number): number {
  if (n <= 0) return 1
  let sum = 0
  for (let i = k; i <= n; i += 1) sum += binomPmf(n, i, p)
  return Math.min(1, Math.max(0, sum))
}

export function binomTwoSidedHalf(n: number, k: number): number {
  if (n <= 0) return 1
  const hi = Math.max(k, n - k)
  return Math.min(1, 2 * binomUpperTail(n, hi, 0.5))
}

function normalizeProbs(arr: number[]): number[] {
  const sum = arr.reduce((a, b) => a + b, 0)
  if (sum <= 0) return arr.map(() => 1 / arr.length)
  return arr.map((v) => v / sum)
}

function top5FromProbs(probs: number[], lastSeen?: Record<number, number>): number[] {
  return [...NUMBERS]
    .sort((a, b) => {
      const diff = probs[b - 1] - probs[a - 1]
      if (Math.abs(diff) > 1e-12) return diff
      if (lastSeen) return (lastSeen[b] ?? -1) - (lastSeen[a] ?? -1)
      return a - b
    })
    .slice(0, 5)
}

export function countSlots(slots: SlotValue[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const s of ALL_SLOTS) counts[String(s)] = 0
  for (const s of slots) {
    const key = String(s)
    if (key in counts) counts[key] += 1
  }
  return counts
}

export function computeChiSquareStat(counts: Record<string, number>, n: number): number {
  if (n <= 0) return 0
  const exp = n / 13
  let chi2 = 0
  for (const s of ALL_SLOTS) {
    const diff = (counts[String(s)] ?? 0) - exp
    chi2 += (diff * diff) / exp
  }
  return chi2
}

export function monteCarloUniformAudit(slots: SlotValue[], trials = 5000) {
  const n = slots.length
  const counts = countSlots(slots)
  if (n === 0) {
    return { chi2: 0, pChi2: 1, top5Sum: 0, pTop5: 1, top5Nums: [] as number[] }
  }
  const obsChi2 = computeChiSquareStat(counts, n)
  const sortedNums = [...NUMBERS].sort((a, b) => counts[String(b)] - counts[String(a)] || a - b)
  const top5Nums = sortedNums.slice(0, 5)
  const top5Sum = top5Nums.reduce((acc, num) => acc + counts[String(num)], 0)

  const exp = n / 13
  const rng = mulberry32(42 + n * 97 + Math.round(obsChi2 * 100))
  let geChi2 = 0
  let geTop5 = 0
  const buf = new Int32Array(13)

  for (let t = 0; t < trials; t += 1) {
    buf.fill(0)
    for (let i = 0; i < n; i += 1) {
      buf[(rng() * 13) | 0] += 1
    }
    let chi2 = 0
    for (let j = 0; j < 13; j += 1) {
      const d = buf[j] - exp
      chi2 += (d * d) / exp
    }
    if (chi2 >= obsChi2 - 1e-12) geChi2 += 1

    const numCounts = Array.from(buf.subarray(0, 12)).sort((a, b) => b - a)
    const t5 = numCounts[0] + numCounts[1] + numCounts[2] + numCounts[3] + numCounts[4]
    if (t5 >= top5Sum) geTop5 += 1
  }

  return {
    chi2: obsChi2,
    pChi2: geChi2 / trials,
    top5Sum,
    pTop5: geTop5 / trials,
    top5Nums,
  }
}

export function computeExpertDistributions(
  history: SpinRow[],
  pecahWeight = 0.4,
): Record<ExpertId, number[]> {
  const n = history.length
  const unif = Array(13).fill(1 / 13)
  if (n === 0) {
    return {
      uniform: unif,
      bayes_global: unif,
      ewma_med: unif,
      short_burst: unif,
      wheel_sector: unif,
      hawkes_recency: unif,
      markov1: unif,
    }
  }

  // 1. Global Dirichlet-Multinomial (alpha = 0.8) + Piala Pecah evidence
  const c = Array(13).fill(0)
  for (let i = 0; i < n; i += 1) {
    c[SLOT_INDEX[String(history[i].slot)]] += 1
    if (pecahWeight > 0) {
      const pecahNums = parsePecahNumbers(history[i].note)
      for (const p of pecahNums) c[p - 1] += pecahWeight
    }
  }
  const pGlobal = normalizeProbs(c.map((v) => v + 0.8))

  // 2. Medium EWMA Dirichlet (gamma = 0.95, half-life ~13.5 spins) + Pecah
  const cm = Array(13).fill(0)
  let wm = 1
  for (let i = n - 1; i >= 0; i -= 1) {
    cm[SLOT_INDEX[String(history[i].slot)]] += wm
    if (pecahWeight > 0) {
      const pecahNums = parsePecahNumbers(history[i].note)
      for (const p of pecahNums) cm[p - 1] += wm * pecahWeight
    }
    wm *= 0.95
  }
  const pMed = normalizeProbs(cm.map((v) => v + 0.6))

  // 3. Hard 12-Spin Short-Burst Window (gamma = 0.86 inside last 12 spins, 0 outside) + Pecah
  const cb = Array(13).fill(0)
  let wb = 1
  const burstStart = Math.max(0, n - 12)
  for (let i = n - 1; i >= burstStart; i -= 1) {
    cb[SLOT_INDEX[String(history[i].slot)]] += wb
    const pecahNums = parsePecahNumbers(history[i].note)
    for (const p of pecahNums) cb[p - 1] += wb * 0.55
    wb *= 0.86
  }
  const pBurst = normalizeProbs(cb.map((v) => v + 0.65))

  // 4. Wheel-Sector Circular Kernel on the 13-slot wheel (0.58 self + 0.17*adj1 + 0.04*adj2)
  const pBlend = Array.from({ length: 13 }, (_, idx) => 0.45 * pGlobal[idx] + 0.55 * pMed[idx])
  const pSector = normalizeProbs(
    Array.from({ length: 13 }, (_, idx) => {
      const m1 = pBlend[(idx + 12) % 13]
      const p1 = pBlend[(idx + 1) % 13]
      const m2 = pBlend[(idx + 11) % 13]
      const p2 = pBlend[(idx + 2) % 13]
      return 0.58 * pBlend[idx] + 0.17 * (m1 + p1) + 0.04 * (m2 + p2)
    }),
  )

  // 5. Multiplicative Empirical-Bayes Hawkes-v2 & Immediate Pecah Follow-Through
  const lastIdx = SLOT_INDEX[String(history[n - 1].slot)]
  let rep1H = 0
  let rep2H = 0
  let adj1H = 0
  for (let i = 1; i < n; i += 1) {
    const cur = SLOT_INDEX[String(history[i].slot)]
    const prev = SLOT_INDEX[String(history[i - 1].slot)]
    if (cur === prev) rep1H += 1
    const dist = Math.min((cur - prev + 13) % 13, (prev - cur + 13) % 13)
    if (dist === 1) adj1H += 1
    if (i >= 2 && cur === SLOT_INDEX[String(history[i - 2].slot)]) rep2H += 1
  }
  const pRep1 = (rep1H + 1.0) / (Math.max(n - 1, 0) + 13.0)
  const pRep2 = (rep2H + 1.0) / (Math.max(n - 2, 0) + 13.0)
  const pAdj1 = (adj1H + 2.0) / (Math.max(n - 1, 0) + 13.0)

  const lift1 = Math.max(0.75, Math.min(1.85, pRep1 * 13.0))
  const lift2 = Math.max(0.8, Math.min(1.6, pRep2 * 13.0))
  const liftAdj = Math.max(0.8, Math.min(1.5, (pAdj1 / 2.0) * 13.0))

  const rawHawkes = [...pMed]
  rawHawkes[lastIdx] *= lift1
  rawHawkes[(lastIdx + 12) % 13] *= liftAdj
  rawHawkes[(lastIdx + 1) % 13] *= liftAdj
  if (n >= 2) {
    const prev2Idx = SLOT_INDEX[String(history[n - 2].slot)]
    rawHawkes[prev2Idx] *= lift2
  }
  // Immediate follow-through boost for recent Piala pecah numbers (lag-1: +35%, lag-2: +17.5%)
  const pecahLag1 = parsePecahNumbers(history[n - 1].note)
  for (const p of pecahLag1) rawHawkes[p - 1] *= 1.35
  if (n >= 2) {
    const pecahLag2 = parsePecahNumbers(history[n - 2].note)
    for (const p of pecahLag2) rawHawkes[p - 1] *= 1.175
  }
  const pHawkes = normalizeProbs(rawHawkes)

  // 6. Discounted Order-1 Markov with Bayesian shrinkage toward Medium EWMA (kappa = 4.5, gamma = 0.95)
  const tc = Array(13).fill(0)
  let wt = 1
  for (let j = n - 2; j >= 0; j -= 1) {
    if (SLOT_INDEX[String(history[j].slot)] === lastIdx) {
      tc[SLOT_INDEX[String(history[j + 1].slot)]] += wt
    }
    wt *= 0.95
  }
  const pMarkov1 = normalizeProbs(tc.map((v, idx) => v + 4.5 * pMed[idx]))

  return {
    uniform: unif,
    bayes_global: pGlobal,
    ewma_med: pMed,
    short_burst: pBurst,
    wheel_sector: pSector,
    hawkes_recency: pHawkes,
    markov1: pMarkov1,
  }
}

export interface WalkForwardStep {
  spin: number
  actual: SlotValue
  picks: number[]
  hit: boolean
  hitPiala?: boolean
  delta: number
  cumNet: number
  cumRate: number
  rollingRate: number
  selectivePlayed?: boolean
  selectiveCumNet?: number
  top5Mass?: number
  coveredMass?: number
}

export interface WalkForwardResult {
  mode: StrategyMode
  warmup: number
  total: number
  hits: number
  rate: number
  cumNet: number
  pBinom13: number
  pBinom12: number
  recent10Hits: number
  recent10Total: number
  streak: number
  steps: WalkForwardStep[]
}

export interface ExpertTelemetry {
  id: ExpertId
  label: string
  desc: string
  weight: number
  hits: number
  total: number
  rate: number
  cumNet: number
  nextPicks: number[]
  top5Mass: number
}

export interface EnsembleTelemetry {
  picks: number[]
  slotProbs: Record<string, number>
  top5Mass: number
  coveredMass: number
  coverPiala: boolean
  pialaProb: number
  suggestCoverPiala: boolean
  normalizedEntropy: number
  logLossSkill: number
  recentLogLossSkill: number
  consensusPct: number
  pecahSignals: number
  shouldSwitchRoom: boolean
  hotSector: {
    slots: SlotValue[]
    mass: number
  }
  expectedEvPct: number
  kellyFractionPct: number
  uniformWeight: number
  dominantExpert: ExpertTelemetry
  experts: ExpertTelemetry[]
  drift: {
    phDrop: number
    threshold: number
    alarm: boolean
  }
  selective: {
    shouldPlay: boolean
    hits: number
    total: number
    skipped: number
    rate: number
    cumNet: number
    reasons: { label: string; pass: boolean; detail: string }[]
  }
  afterLast: SlotValue[]
  lastSlot: SlotValue | null
}

function evaluateHedgeEngine(
  spins: SpinRow[],
  warmup = 15,
  payoutGross = 12,
  coverPiala = true,
  eta = 0.5,
  share = 0.05,
): {
  walkAll: WalkForwardResult
  walkSelective: WalkForwardResult
  ensemble: EnsembleTelemetry
  expertWalks: Record<ExpertId, WalkForwardResult>
} {
  const E = EXPERT_IDS.length
  const weights: Record<ExpertId, number> = Object.fromEntries(
    EXPERT_IDS.map((id) => [id, 1 / E]),
  ) as Record<ExpertId, number>

  const stakeSlots = coverPiala ? 6 : 5
  const winProfit = payoutGross - stakeSlots
  const loseDelta = -stakeSlots
  const breakEven = stakeSlots / payoutGross
  const baseline13 = coverPiala ? BASELINE_COVERED_13 : BASELINE_RANDOM_13
  const missBaseline = coverPiala ? 7 / 13 : 8 / 13
  const phRef = coverPiala ? 0.52 : 0.45
  const unifThreshold = (1 / E) * 1.1
  const log13 = Math.log(13)

  let llModel = 0
  let llUniform = 0
  const llHistory: number[] = []
  let phCum = 0
  let phMax = 0
  const phThreshold = 2.0

  const stepsAll: WalkForwardStep[] = []
  const stepsSel: WalkForwardStep[] = []
  let hitsAll = 0
  let cumNetAll = 0
  let hitsSel = 0
  let totalSel = 0
  let cumNetSel = 0
  let liveStreak = 0

  const expSteps: Record<ExpertId, WalkForwardStep[]> = Object.fromEntries(
    EXPERT_IDS.map((id) => [id, []]),
  ) as unknown as Record<ExpertId, WalkForwardStep[]>
  const expHits: Record<ExpertId, number> = Object.fromEntries(
    EXPERT_IDS.map((id) => [id, 0]),
  ) as Record<ExpertId, number>
  const expNet: Record<ExpertId, number> = Object.fromEntries(
    EXPERT_IDS.map((id) => [id, 0]),
  ) as Record<ExpertId, number>

  const lastSeen: Record<number, number> = {}
  for (const n of NUMBERS) lastSeen[n] = -1

  for (let t = 0; t < spins.length; t += 1) {
    const hist = spins.slice(0, t)
    const exps = computeExpertDistributions(hist, 0.4)
    const mix = normalizeProbs(
      Array.from({ length: 13 }, (_, idx) =>
        EXPERT_IDS.reduce((sum, id) => sum + weights[id] * exps[id][idx], 0),
      ),
    )
    const top5 = top5FromProbs(mix, lastSeen)
    const top5Mass = top5.reduce((s, num) => s + mix[num - 1], 0)
    const coveredMass = coverPiala ? top5Mass + mix[12] : top5Mass

    const actual = spins[t].slot
    const ai = SLOT_INDEX[String(actual)]

    if (t >= warmup) {
      const skillGlobalPrior = llUniform > 0 ? 1 - llModel / llUniform : 0
      const recentSliceLL = llHistory.slice(-15)
      const skillRecentPrior =
        recentSliceLL.length >= 8
          ? 1 - recentSliceLL.reduce((a, b) => a + b, 0) / (recentSliceLL.length * log13)
          : skillGlobalPrior
      const skillOk = (skillGlobalPrior > 0 && skillRecentPrior > 0) || stepsAll.length < 3
      const phAlarm = phMax - phCum >= phThreshold
      const play =
        coveredMass >= breakEven + 0.025 &&
        weights.uniform < unifThreshold &&
        skillOk &&
        !phAlarm &&
        liveStreak > -3

      const llStep = -Math.log(Math.max(mix[ai], 1e-12))
      llModel += llStep
      llUniform += log13
      llHistory.push(llStep)

      const hitPiala = coverPiala && actual === 'piala'
      const hitNum = typeof actual === 'number' && top5.includes(actual)
      const hit = hitNum || hitPiala
      if (hit) hitsAll += 1
      const delta = hit ? winProfit : loseDelta
      cumNetAll += delta
      liveStreak = hit ? (liveStreak > 0 ? liveStreak + 1 : 1) : liveStreak < 0 ? liveStreak - 1 : -1

      if (play) {
        totalSel += 1
        if (hit) hitsSel += 1
        cumNetSel += delta
      }

      const recentSlice = stepsAll.slice(-9)
      const recentHits = recentSlice.reduce((s, item) => s + (item.hit ? 1 : 0), 0) + (hit ? 1 : 0)
      const rollingRate = (recentHits / (recentSlice.length + 1)) * 100

      const stepRow: WalkForwardStep = {
        spin: t + 1,
        actual,
        picks: top5,
        hit,
        hitPiala,
        delta,
        cumNet: cumNetAll,
        cumRate: (hitsAll / (stepsAll.length + 1)) * 100,
        rollingRate,
        selectivePlayed: play,
        selectiveCumNet: cumNetSel,
        top5Mass,
        coveredMass,
      }
      stepsAll.push(stepRow)

      if (play) {
        stepsSel.push({
          ...stepRow,
          cumNet: cumNetSel,
          cumRate: (hitsSel / totalSel) * 100,
        })
      }

      // Per-expert tracking
      for (const id of EXPERT_IDS) {
        const et5 = top5FromProbs(exps[id], lastSeen)
        const eHit = (typeof actual === 'number' && et5.includes(actual)) || hitPiala
        if (eHit) expHits[id] += 1
        const eDelta = eHit ? winProfit : loseDelta
        expNet[id] += eDelta
        const prevSlice = expSteps[id].slice(-9)
        const prevHits = prevSlice.reduce((s, it) => s + (it.hit ? 1 : 0), 0) + (eHit ? 1 : 0)
        expSteps[id].push({
          spin: t + 1,
          actual,
          picks: et5,
          hit: eHit,
          hitPiala,
          delta: eDelta,
          cumNet: expNet[id],
          cumRate: (expHits[id] / (expSteps[id].length + 1)) * 100,
          rollingRate: (prevHits / (prevSlice.length + 1)) * 100,
        })
      }

      // Update Page-Hinkley drift detector
      phCum += (hit ? 1 : 0) - phRef
      if (phCum > phMax) phMax = phCum
      if (hit && phMax > phCum) {
        phMax = Math.max(phCum, phMax - 0.35)
      }
    }

    // Fixed-Share Hedge weight update (starts at spin 4 so warmup calibrates weights)
    if (t >= 3) {
      const post: Record<string, number> = {}
      let sumPost = 0
      for (const id of EXPERT_IDS) {
        const ll = -Math.log(Math.max(exps[id][ai], 1e-12))
        const et5 = top5FromProbs(exps[id], lastSeen)
        const eCoveredHit =
          (typeof actual === 'number' && et5.includes(actual)) || (coverPiala && actual === 'piala')
        const t5Loss = eCoveredHit ? 0 : 1.15
        const loss = 0.5 * (ll - log13) + 0.5 * (t5Loss - missBaseline * 1.15)
        const val = weights[id] * Math.exp(-eta * loss)
        post[id] = val
        sumPost += val
      }
      if (sumPost > 0) {
        for (const id of EXPERT_IDS) {
          weights[id] = (1 - share) * (post[id] / sumPost) + share * (1 / E)
        }
      }
    }

    if (typeof actual === 'number') lastSeen[actual] = t
  }

  // Next-spin posterior distribution using full history (including pecah notes)
  const nextExps = computeExpertDistributions(spins, 0.4)
  const nextMix = normalizeProbs(
    Array.from({ length: 13 }, (_, idx) =>
      EXPERT_IDS.reduce((sum, id) => sum + weights[id] * nextExps[id][idx], 0),
    ),
  )
  const nextPicks = spins.length > 0 ? top5FromProbs(nextMix, lastSeen) : []
  const nextTop5Mass = nextPicks.reduce((s, num) => s + nextMix[num - 1], 0)
  const pialaProb = nextMix[12]
  const nextCoveredMass = coverPiala ? nextTop5Mass + pialaProb : nextTop5Mass

  const slotProbs: Record<string, number> = {}
  ALL_SLOTS.forEach((s, idx) => {
    slotProbs[String(s)] = nextMix[idx]
  })

  // Hottest 3 consecutive slots on the 13-slot wheel
  let bestSectorStart = 0
  let bestSectorMass = 0
  for (let start = 0; start < 13; start += 1) {
    const m = nextMix[start] + nextMix[(start + 1) % 13] + nextMix[(start + 2) % 13]
    if (m > bestSectorMass) {
      bestSectorMass = m
      bestSectorStart = start
    }
  }
  const hotSector = {
    slots: [
      ALL_SLOTS[bestSectorStart],
      ALL_SLOTS[(bestSectorStart + 1) % 13],
      ALL_SLOTS[(bestSectorStart + 2) % 13],
    ],
    mass: bestSectorMass,
  }

  // Average Top-5 consensus across the 6 non-uniform experts
  const nonUniformIds = EXPERT_IDS.filter((id) => id !== 'uniform')
  const pickSet = new Set(nextPicks)
  let consensusPct = 0
  if (nextPicks.length === 5 && nonUniformIds.length > 0) {
    const sumAgree = nonUniformIds.reduce((acc, id) => {
      const et5 = top5FromProbs(nextExps[id], lastSeen)
      const shared = et5.filter((num) => pickSet.has(num)).length
      return acc + shared / 5
    }, 0)
    consensusPct = (sumAgree / nonUniformIds.length) * 100
  }

  const pecahSignals = spins.reduce((acc, r) => acc + parsePecahNumbers(r.note).length, 0)

  const entropy =
    -nextMix.reduce((acc, p) => acc + p * Math.log(Math.max(p, 1e-12)), 0) / log13
  const logLossSkill = llUniform > 0 ? (1 - llModel / llUniform) * 100 : 0
  const recentLL = llHistory.slice(-15)
  const recentLogLossSkill =
    recentLL.length >= 8
      ? (1 - recentLL.reduce((a, b) => a + b, 0) / (recentLL.length * log13)) * 100
      : logLossSkill
  const phDrop = Math.max(0, phMax - phCum)
  const phAlarmNow = phDrop >= phThreshold

  const lastSlot = spins.length > 0 ? spins[spins.length - 1].slot : null
  const afterLast: SlotValue[] = []
  if (lastSlot !== null) {
    for (let i = 0; i < spins.length - 1; i += 1) {
      if (spins[i].slot === lastSlot) afterLast.push(spins[i + 1].slot)
    }
  }
  const pialaAfterLastRate =
    afterLast.length >= 2
      ? afterLast.filter((x) => x === 'piala').length / afterLast.length
      : 0
  const suggestCoverPiala = spins.length >= 10 && (pialaProb >= 0.095 || pialaAfterLastRate >= 0.22)

  // Build walk-forward summary helper
  const summarize = (mode: StrategyMode, steps: WalkForwardStep[], hits: number, cumNet: number): WalkForwardResult => {
    const total = steps.length
    const recent10 = steps.slice(-10)
    const recent10Hits = recent10.reduce((s, st) => s + (st.hit ? 1 : 0), 0)
    let streak = 0
    for (let i = steps.length - 1; i >= 0; i -= 1) {
      if (i === steps.length - 1) streak = steps[i].hit ? 1 : -1
      else if (steps[i].hit && streak > 0) streak += 1
      else if (!steps[i].hit && streak < 0) streak -= 1
      else break
    }
    return {
      mode,
      warmup,
      total,
      hits,
      rate: total > 0 ? hits / total : 0,
      cumNet,
      pBinom13: total > 0 ? binomUpperTail(total, hits, baseline13) : 1,
      pBinom12: total > 0 ? binomUpperTail(total, hits, BASELINE_RANDOM_12) : 1,
      recent10Hits,
      recent10Total: recent10.length,
      streak,
      steps,
    }
  }

  const walkAll = summarize('hedge', stepsAll, hitsAll, cumNetAll)
  const walkSelective = summarize('hedge_selective', stepsSel, hitsSel, cumNetSel)
  const expertWalks = Object.fromEntries(
    EXPERT_IDS.map((id) => [
      id,
      summarize(id === 'uniform' ? 'locked' : (id as StrategyMode), expSteps[id], expHits[id], expNet[id]),
    ]),
  ) as Record<ExpertId, WalkForwardResult>

  const experts: ExpertTelemetry[] = EXPERT_META.map((meta) => {
    const eTop5 = spins.length > 0 ? top5FromProbs(nextExps[meta.id], lastSeen) : []
    const eMass = eTop5.reduce((s, num) => s + nextExps[meta.id][num - 1], 0)
    const tot = expSteps[meta.id].length
    return {
      id: meta.id,
      label: meta.label,
      desc: meta.desc,
      weight: weights[meta.id],
      hits: expHits[meta.id],
      total: tot,
      rate: tot > 0 ? expHits[meta.id] / tot : 0,
      cumNet: expNet[meta.id],
      nextPicks: eTop5,
      top5Mass: eMass,
    }
  }).sort((a, b) => b.weight - a.weight)

  const expectedEvPct = ((nextCoveredMass * payoutGross - stakeSlots) / stakeSlots) * 100

  // Strict Dual-Skill Selective Play Gate for next spin
  const massThreshold = breakEven + 0.025
  const passSample = spins.length >= 25
  const passMass = nextCoveredMass >= massThreshold
  const passUniform = weights.uniform < unifThreshold
  const passSkill = logLossSkill > 0 && recentLogLossSkill > 0
  const passDrift = !phAlarmNow && walkAll.streak > -3

  const shouldPlay = passSample && passMass && passUniform && passSkill && passDrift
  const shouldSwitchRoom =
    spins.length >= 30 &&
    !shouldPlay &&
    (weights.uniform >= 0.2 || (logLossSkill <= -1.0 && recentLogLossSkill <= -1.0))

  // Quarter-Kelly sizing (strictly 0% if gate fails)
  const bOdds = (payoutGross - stakeSlots) / stakeSlots
  const rawKelly = bOdds > 0 ? (nextCoveredMass * (bOdds + 1) - 1) / bOdds : 0
  const kellyFractionPct = shouldPlay && rawKelly > 0 ? Math.min(8, rawKelly * 0.25 * 100) : 0

  const reasons = [
    {
      label: 'Minimal 25 spin (15 awal + 10 pantauan)',
      pass: passSample,
      detail: `${spins.length} / 25`,
    },
    {
      label: coverPiala
        ? `Probabilitas 5+Piala >= ${(massThreshold * 100).toFixed(1)}%`
        : `Probabilitas Top-5 >= ${(massThreshold * 100).toFixed(1)}%`,
      pass: passMass,
      detail: `${(nextCoveredMass * 100).toFixed(1)}%`,
    },
    {
      label: `Dual-Skill > 0% & Uniform < ${(unifThreshold * 100).toFixed(1)}%`,
      pass: passUniform && passSkill,
      detail: `G ${logLossSkill >= 0 ? '+' : ''}${logLossSkill.toFixed(1)}% / 15s ${recentLogLossSkill >= 0 ? '+' : ''}${recentLogLossSkill.toFixed(1)}%`,
    },
    {
      label: 'Stabilitas rezim (Page-Hinkley & Streak aman)',
      pass: passDrift,
      detail: phAlarmNow
        ? `Drift ${phDrop.toFixed(2)} >= ${phThreshold.toFixed(1)}`
        : walkAll.streak <= -3
          ? `Miss ${Math.abs(walkAll.streak)}x`
          : `Drift ${phDrop.toFixed(2)} (Aman)`,
    },
  ]

  return {
    walkAll,
    walkSelective,
    expertWalks,
    ensemble: {
      picks: nextPicks,
      slotProbs,
      top5Mass: nextTop5Mass,
      coveredMass: nextCoveredMass,
      coverPiala,
      pialaProb,
      suggestCoverPiala,
      normalizedEntropy: entropy,
      logLossSkill,
      recentLogLossSkill,
      consensusPct,
      pecahSignals,
      shouldSwitchRoom,
      hotSector,
      expectedEvPct,
      kellyFractionPct,
      uniformWeight: weights.uniform,
      dominantExpert: experts[0],
      experts,
      drift: {
        phDrop,
        threshold: phThreshold,
        alarm: phAlarmNow,
      },
      selective: {
        shouldPlay,
        hits: hitsSel,
        total: totalSel,
        skipped: Math.max(0, stepsAll.length - totalSel),
        rate: totalSel > 0 ? hitsSel / totalSel : 0,
        cumNet: cumNetSel,
        reasons,
      },
      afterLast,
      lastSlot,
    },
  }
}

function evaluateLegacyRule(
  slots: SlotValue[],
  mode: 'locked' | 'cold',
  warmup = 15,
  payoutGross = 12,
  coverPiala = true,
): WalkForwardResult {
  const steps: WalkForwardStep[] = []
  let hits = 0
  let cumNet = 0
  const stakeSlots = coverPiala ? 6 : 5
  const winProfit = payoutGross - stakeSlots
  const loseDelta = -stakeSlots
  const baseline13 = coverPiala ? BASELINE_COVERED_13 : BASELINE_RANDOM_13

  for (let idx = warmup; idx < slots.length; idx += 1) {
    const hist = slots.slice(0, idx)
    const counts = countSlots(hist)
    const lastSlot = hist[hist.length - 1]
    const transCount: Record<number, number> = {}
    const lastSeen: Record<number, number> = {}
    for (const n of NUMBERS) {
      transCount[n] = 0
      lastSeen[n] = -1
    }
    for (let i = 0; i < hist.length - 1; i += 1) {
      if (hist[i] === lastSlot && typeof hist[i + 1] === 'number') {
        transCount[hist[i + 1] as number] += 1
      }
    }
    for (let i = 0; i < hist.length; i += 1) {
      if (typeof hist[i] === 'number') lastSeen[hist[i] as number] = i
    }

    const picks = [...NUMBERS]
      .sort((a, b) => {
        if (mode === 'cold') {
          const ca = counts[String(a)]
          const cb = counts[String(b)]
          if (ca !== cb) return ca - cb
          return lastSeen[a] - lastSeen[b]
        }
        const sa = transCount[a] * 1.5 + counts[String(a)]
        const sb = transCount[b] * 1.5 + counts[String(b)]
        if (sb !== sa) return sb - sa
        return lastSeen[b] - lastSeen[a]
      })
      .slice(0, 5)

    const actual = slots[idx]
    const hitPiala = coverPiala && actual === 'piala'
    const hit = (typeof actual === 'number' && picks.includes(actual)) || hitPiala
    if (hit) hits += 1
    const delta = hit ? winProfit : loseDelta
    cumNet += delta
    const recentSlice = steps.slice(-9)
    const recentHits = recentSlice.reduce((s, it) => s + (it.hit ? 1 : 0), 0) + (hit ? 1 : 0)
    steps.push({
      spin: idx + 1,
      actual,
      picks,
      hit,
      hitPiala,
      delta,
      cumNet,
      cumRate: (hits / (steps.length + 1)) * 100,
      rollingRate: (recentHits / (recentSlice.length + 1)) * 100,
    })
  }

  const total = steps.length
  const recent10 = steps.slice(-10)
  const recent10Hits = recent10.reduce((s, st) => s + (st.hit ? 1 : 0), 0)
  let streak = 0
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    if (i === steps.length - 1) streak = steps[i].hit ? 1 : -1
    else if (steps[i].hit && streak > 0) streak += 1
    else if (!steps[i].hit && streak < 0) streak -= 1
    else break
  }

  return {
    mode,
    warmup,
    total,
    hits,
    rate: total > 0 ? hits / total : 0,
    cumNet,
    pBinom13: total > 0 ? binomUpperTail(total, hits, baseline13) : 1,
    pBinom12: total > 0 ? binomUpperTail(total, hits, BASELINE_RANDOM_12) : 1,
    recent10Hits,
    recent10Total: recent10.length,
    streak,
    steps,
  }
}

export function lag1MutualInformation(slots: SlotValue[]): number {
  const m = slots.length - 1
  if (m <= 0) return 0
  const pairs = new Map<string, number>()
  const c1 = new Map<string, number>()
  const c2 = new Map<string, number>()
  for (let i = 0; i < m; i += 1) {
    const a = String(slots[i])
    const b = String(slots[i + 1])
    const key = `${a}|${b}`
    pairs.set(key, (pairs.get(key) ?? 0) + 1)
    c1.set(a, (c1.get(a) ?? 0) + 1)
    c2.set(b, (c2.get(b) ?? 0) + 1)
  }
  let mi = 0
  for (const [key, v] of pairs.entries()) {
    const [a, b] = key.split('|')
    mi += (v / m) * Math.log((v * m) / ((c1.get(a) ?? 1) * (c2.get(b) ?? 1)))
  }
  return mi
}

function evaluateWalkForwardFastHits(slots: SlotValue[], warmup: number): number {
  const counts: Record<string, number> = {}
  const trans: Record<string, Record<number, number>> = {}
  const lastSeen: Record<number, number> = {}
  for (const s of ALL_SLOTS) {
    counts[String(s)] = 0
    trans[String(s)] = {}
    for (const n of NUMBERS) trans[String(s)][n] = 0
  }
  for (const n of NUMBERS) lastSeen[n] = -1

  for (let i = 0; i < warmup; i += 1) {
    const v = slots[i]
    counts[String(v)] += 1
    if (typeof v === 'number') lastSeen[v] = i
    if (i > 0 && typeof v === 'number') trans[String(slots[i - 1])][v] += 1
  }

  let hits = 0
  for (let idx = warmup; idx < slots.length; idx += 1) {
    const prevKey = String(slots[idx - 1])
    const tc = trans[prevKey]
    const ranked = [...NUMBERS].sort((a, b) => {
      const sa = tc[a] * 1.5 + counts[String(a)]
      const sb = tc[b] * 1.5 + counts[String(b)]
      if (sb !== sa) return sb - sa
      return lastSeen[b] - lastSeen[a]
    })
    const cur = slots[idx]
    if (
      cur === ranked[0] ||
      cur === ranked[1] ||
      cur === ranked[2] ||
      cur === ranked[3] ||
      cur === ranked[4]
    ) {
      hits += 1
    }
    counts[String(cur)] += 1
    if (typeof cur === 'number') {
      lastSeen[cur] = idx
      trans[prevKey][cur] += 1
    }
  }
  return hits
}

export interface PermutationAuditResult {
  ready: boolean
  obsMi: number
  pMi: number
  obsLockedHits: number
  totalTests: number
  permAvgLocked: number
  pOrderLocked: number
  trials: number
}

export function runPermutationAudit(slots: SlotValue[], warmup = 15, trials = 2500): PermutationAuditResult {
  const n = slots.length
  if (n <= warmup + 2) {
    return { ready: false, obsMi: 0, pMi: 1, obsLockedHits: 0, totalTests: 0, permAvgLocked: 0, pOrderLocked: 1, trials: 0 }
  }
  const obsMi = lag1MutualInformation(slots)
  const obsWalk = evaluateLegacyRule(slots, 'locked', warmup, 12)
  const obsLockedHits = obsWalk.hits

  const shuf = [...slots]
  const rng = mulberry32(1337 + n * 31)
  let geMi = 0
  let geLocked = 0
  let sumLocked = 0

  for (let t = 0; t < trials; t += 1) {
    for (let i = n - 1; i > 0; i -= 1) {
      const j = (rng() * (i + 1)) | 0
      const tmp = shuf[i]
      shuf[i] = shuf[j]
      shuf[j] = tmp
    }
    if (lag1MutualInformation(shuf) >= obsMi - 1e-12) geMi += 1
    const h = evaluateWalkForwardFastHits(shuf, warmup)
    sumLocked += h
    if (h >= obsLockedHits) geLocked += 1
  }

  return {
    ready: true,
    obsMi,
    pMi: geMi / trials,
    obsLockedHits,
    totalTests: obsWalk.total,
    permAvgLocked: sumLocked / trials,
    pOrderLocked: geLocked / trials,
    trials,
  }
}

export interface RoomAnalysis {
  n: number
  coverPiala: boolean
  counts: Record<string, number>
  chi2: number
  pChi2: number
  top5Sum: number
  top5Share: number
  pTop5: number
  top5FreqNums: number[]
  ensemble: EnsembleTelemetry
  nextPick: {
    picks: number[]
    scores: Record<number, number>
    afterLast: SlotValue[]
    lastSlot: SlotValue | null
  }
  walkLocked: WalkForwardResult
  walkSelective: WalkForwardResult
  ablation: (WalkForwardResult & { id: StrategyMode; label: string })[]
  breakEvenRate: number
  houseEdge13: number
  splits: {
    numericTotal: number
    evenCount: number
    oddCount: number
    pEven: number
    highCount: number
    lowCount: number
    pHigh: number
    group14: number
    group58: number
    group912: number
    runsCount: number
    runsExpected: number
    runsZ: number | null
  }
  splitHalf: {
    mid: number
    secondLen: number
    topH1: { num: number; count: number }[]
    topH2: { num: number; count: number }[]
    overlap: number[]
    hitsH1OnH2: number
    pH1OnH2: number
  } | null
  transitionsBySlot: Record<string, SlotValue[]>
  gates: {
    gate1: boolean
    gate2: boolean
    gate3: boolean
    phaseCooling: boolean
    missAlarm: boolean
  }
  verdict: {
    code: 'empty' | 'monitoring' | 'active_bias' | 'phase_ended' | 'flat_random'
    tone: 'neutral' | 'warning' | 'success' | 'danger'
    label: string
    summary: string
  }
}

export function analyzeRoom(
  spins: SpinRow[],
  payoutGross = 12,
  warmup = 15,
  coverPiala = true,
): RoomAnalysis {
  const slots = spins.map((r) => r.slot)
  const n = slots.length
  const counts = countSlots(slots)
  const mc = monteCarloUniformAudit(slots, n > 0 ? 5000 : 0)

  const hedgeEval = evaluateHedgeEngine(spins, warmup, payoutGross, coverPiala)
  const legacyLocked = evaluateLegacyRule(slots, 'locked', warmup, payoutGross, coverPiala)
  const legacyCold = evaluateLegacyRule(slots, 'cold', warmup, payoutGross, coverPiala)

  const ablation: (WalkForwardResult & { id: StrategyMode; label: string })[] = [
    { id: 'hedge', label: 'Hedge Ensemble v4.3 (Semua Spin)', ...hedgeEval.walkAll },
    { id: 'hedge_selective', label: 'Hedge v4.3 (Mode Selektif / Auto-Skip)', ...hedgeEval.walkSelective },
    { id: 'locked', label: 'Legacy v1 (Freq + 1.5x Markov)', ...legacyLocked },
    { id: 'wheel_sector', label: 'Expert: Wheel-Sector Kernel', ...hedgeEval.expertWalks.wheel_sector },
    { id: 'hawkes_recency', label: 'Expert: Hawkes-v2 & Pecah Echo', ...hedgeEval.expertWalks.hawkes_recency },
    { id: 'short_burst', label: 'Expert: Short-Burst (12 Spin)', ...hedgeEval.expertWalks.short_burst },
    { id: 'bayes_global', label: 'Expert: Bayes Global (+Pecah)', ...hedgeEval.expertWalks.bayes_global },
    { id: 'ewma_med', label: 'Expert: EWMA Medium (gamma 0.95)', ...hedgeEval.expertWalks.ewma_med },
    { id: 'markov1', label: 'Expert: Markov-1 Smoothed', ...hedgeEval.expertWalks.markov1 },
    { id: 'cold', label: 'Pembanding: Set Dingin (Terjarang)', ...legacyCold },
  ]

  const numeric = slots.filter((s): s is number => typeof s === 'number')
  const m = numeric.length
  const evenCount = numeric.filter((x) => x % 2 === 0).length
  const oddCount = m - evenCount
  const highCount = numeric.filter((x) => x >= 7).length
  const lowCount = m - highCount
  const group14 = numeric.filter((x) => x <= 4).length
  const group58 = numeric.filter((x) => x >= 5 && x <= 8).length
  const group912 = numeric.filter((x) => x >= 9).length

  let runsZ: number | null = null
  let runsCount = 0
  let runsExpected = 0
  if (highCount > 0 && lowCount > 0 && m >= 6) {
    runsCount = 1
    for (let i = 1; i < m; i += 1) {
      if ((numeric[i] >= 7) !== (numeric[i - 1] >= 7)) runsCount += 1
    }
    runsExpected = 1 + (2 * highCount * lowCount) / m
    const denom = m * m * (m - 1)
    const variance = (2 * highCount * lowCount * (2 * highCount * lowCount - m)) / denom
    if (variance > 0) runsZ = (runsCount - runsExpected) / Math.sqrt(variance)
  }

  let splitHalf: RoomAnalysis['splitHalf'] = null
  if (n >= 16) {
    const mid = Math.floor(n / 2)
    const h1 = countSlots(slots.slice(0, mid))
    const h2 = countSlots(slots.slice(mid))
    const topH1 = [...NUMBERS].sort((a, b) => h1[String(b)] - h1[String(a)] || a - b).slice(0, 5)
    const topH2 = [...NUMBERS].sort((a, b) => h2[String(b)] - h2[String(a)] || a - b).slice(0, 5)
    const overlap = topH1.filter((x) => topH2.includes(x))
    const hitsH1OnH2 = slots.slice(mid).filter((x) => (typeof x === 'number' && topH1.includes(x)) || (coverPiala && x === 'piala')).length
    splitHalf = {
      mid,
      secondLen: n - mid,
      topH1: topH1.map((num) => ({ num, count: h1[String(num)] })),
      topH2: topH2.map((num) => ({ num, count: h2[String(num)] })),
      overlap,
      hitsH1OnH2,
      pH1OnH2: binomUpperTail(n - mid, hitsH1OnH2, coverPiala ? BASELINE_COVERED_13 : BASELINE_RANDOM_13),
    }
  }

  const transitionsBySlot: Record<string, SlotValue[]> = {}
  for (const s of ALL_SLOTS) {
    const list: SlotValue[] = []
    for (let i = 0; i < n - 1; i += 1) {
      if (slots[i] === s) list.push(slots[i + 1])
    }
    transitionsBySlot[String(s)] = list
  }

  const ens = hedgeEval.ensemble
  const wf = hedgeEval.walkAll
  const stakeSlots = coverPiala ? 6 : 5
  const top5Share = n > 0 ? mc.top5Sum / n : 0
  const gate1 = n >= 25
  const gate2 = ens.coveredMass >= stakeSlots / payoutGross + 0.025 && ens.uniformWeight < (1 / EXPERT_IDS.length) * 1.1
  const gate3 = ens.logLossSkill > 0 && ens.recentLogLossSkill > 0 && !ens.drift.alarm && wf.streak > -3
  const phaseCooling =
    ens.drift.alarm ||
    ens.recentLogLossSkill <= 0 ||
    (wf.recent10Total >= 5 && wf.recent10Hits / wf.recent10Total <= (coverPiala ? 0.45 : 0.4))
  const missAlarm = wf.streak <= -3

  let verdict: RoomAnalysis['verdict'] = {
    code: 'empty',
    tone: 'neutral',
    label: 'Belum Ada Data',
    summary: 'Catat minimal 15 spin awal dari bar riwayat game lalu pantau 10 spin agar 7 expert Hedge v4 terkalibrasi.',
  }

  if (n > 0 && n < 25) {
    verdict = {
      code: 'monitoring',
      tone: 'warning',
      label: 'Kalibrasi / Pantau',
      summary: `Baru ${n}/25 spin terkumpul. Expert terkuat sementara: ${ens.dominantExpert.label} (${(ens.dominantExpert.weight * 100).toFixed(0)}%). Tahan bet sampai N = 25.`,
    }
  } else if (n >= 25) {
    if (ens.selective.shouldPlay) {
      verdict = {
        code: 'active_bias',
        tone: 'success',
        label: 'Sinyal Aktif (Layak Uji)',
        summary: `Lolos 4 syarat Hedge v4: Mass ${coverPiala ? '5+Piala' : 'Top-5'} ${(ens.coveredMass * 100).toFixed(1)}%, Dual-Skill (+${ens.logLossSkill.toFixed(1)}% / +${ens.recentLogLossSkill.toFixed(1)}%), konsensus ${ens.consensusPct.toFixed(0)}%, expert ${ens.dominantExpert.label}. Saran 1/4-Kelly: ${ens.kellyFractionPct.toFixed(1)}% saldo.`,
      }
    } else if (ens.drift.alarm || (ens.logLossSkill > 0 && (phaseCooling || missAlarm))) {
      verdict = {
        code: 'phase_ended',
        tone: 'danger',
        label: 'Skip Spin (Fase Mendingin)',
        summary: `Skill 15-spin ${ens.recentLogLossSkill >= 0 ? '+' : ''}${ens.recentLogLossSkill.toFixed(1)}% atau Page-Hinkley drift ${ens.drift.phDrop.toFixed(2)} (10 terakhir ${wf.recent10Hits}/${wf.recent10Total}). Tahan bet sambil menunggu sektor baru terbentuk.`,
      }
    } else {
      verdict = {
        code: 'flat_random',
        tone: 'danger',
        label: 'Skip Spin (Acak Datar)',
        summary: `Dual-Skill (${ens.logLossSkill >= 0 ? '+' : ''}${ens.logLossSkill.toFixed(1)}% / 15s ${ens.recentLogLossSkill >= 0 ? '+' : ''}${ens.recentLogLossSkill.toFixed(1)}%) & Uniform ${(ens.uniformWeight * 100).toFixed(1)}%. Tidak ada edge terukur dibanding RNG acak (house edge ${(((1 / 13) * payoutGross - 1) * 100).toFixed(2)}%).`,
      }
    }
  }

  const nextScores: Record<number, number> = {}
  for (const num of NUMBERS) nextScores[num] = (ens.slotProbs[String(num)] ?? 0) * 100

  return {
    n,
    coverPiala,
    counts,
    chi2: mc.chi2,
    pChi2: mc.pChi2,
    top5Sum: mc.top5Sum,
    top5Share,
    pTop5: mc.pTop5,
    top5FreqNums: mc.top5Nums,
    ensemble: ens,
    nextPick: {
      picks: ens.picks,
      scores: nextScores,
      afterLast: ens.afterLast,
      lastSlot: ens.lastSlot,
    },
    walkLocked: wf,
    walkSelective: hedgeEval.walkSelective,
    ablation,
    breakEvenRate: (stakeSlots / payoutGross) * 100,
    houseEdge13: ((1 / 13) * payoutGross - 1) * 100,
    splits: {
      numericTotal: m,
      evenCount,
      oddCount,
      pEven: binomTwoSidedHalf(m, evenCount),
      highCount,
      lowCount,
      pHigh: binomTwoSidedHalf(m, highCount),
      group14,
      group58,
      group912,
      runsCount,
      runsExpected,
      runsZ,
    },
    splitHalf,
    transitionsBySlot,
    gates: { gate1, gate2, gate3, phaseCooling, missAlarm },
    verdict,
  }
}
