/**
 * Las preguntas de bienvenida y lo que se crea con las respuestas. Nada se
 * inventa: el presupuesto sugerido sale del ingreso que escribe el usuario y se
 * muestra cómo se calculó. La app nativa tiene una copia idéntica en
 * mobile/src/lib/onboarding.ts.
 */
export type Habit = "QUIT" | "USING" | "FIRST"

export const HABITS: { id: Habit; title: string; detail: string }[] = [
  { id: "QUIT", title: "Sí, pero las dejé a los pocos días", detail: "Anotar todo a mano cansa" },
  { id: "USING", title: "Sí, uso una o un Excel", detail: "Quiero algo más simple" },
  { id: "FIRST", title: "Es mi primera vez", detail: "Quiero empezar a ordenarme" },
]

/** Respuesta a la primera pregunta: por qué esta vez sí va a durar */
export function habitMessage(habit: Habit | null): string {
  if (habit === "QUIT") return "Esta vez no tienes que anotar todo: Lumio lee los correos de tu banco y registra por ti."
  if (habit === "USING") return "Trae lo que ya tienes y deja que Lumio registre solo desde tu correo."
  return "Empieza fácil: cuéntale tus gastos hablando o con una foto del recibo."
}

export const CAPTURE_WAYS = [
  { id: "email", title: "Desde tu correo", detail: "Los avisos del banco se registran solos" },
  { id: "voice", title: "Hablando", detail: "\"Gasté 25 en taxi\" y listo" },
  { id: "scan", title: "Con una foto o PDF", detail: "Boletas, facturas y vouchers" },
  { id: "chat", title: "Escribiendo", detail: "Como un chat, varios gastos a la vez" },
] as const

export type GoalKind = "EMERGENCY" | "TRAVEL" | "PURCHASE" | "DEBT" | "NONE"

export const GOALS: { id: GoalKind; title: string; name: string; goalType: string; icon: string }[] = [
  { id: "EMERGENCY", title: "Fondo de emergencia", name: "Fondo de emergencia", goalType: "EMERGENCY", icon: "shield" },
  { id: "TRAVEL", title: "Un viaje", name: "Mi viaje", goalType: "TRAVEL", icon: "plane" },
  { id: "PURCHASE", title: "Comprar algo", name: "Mi compra", goalType: "PURCHASE", icon: "shopping-bag" },
  { id: "DEBT", title: "Salir de deudas", name: "Salir de deudas", goalType: "OTHER", icon: "trending-down" },
  { id: "NONE", title: "Por ahora no", name: "", goalType: "OTHER", icon: "target" },
]

/** Lo que se aparta para ahorrar al sugerir el presupuesto */
export const SAVE_SHARE = 0.2

export function suggestBudget(income: number): { amount: number; saving: number } | null {
  if (!(income > 0)) return null
  const amount = Math.floor((income * (1 - SAVE_SHARE)) / 10) * 10
  return { amount, saving: Math.round((income - amount) * 100) / 100 }
}

export interface OnboardingAnswers {
  habit: Habit | null
  country: string
  currency: string
  timezone: string
  income: number
  goal: GoalKind
  goalAmount: number
  goalMonths: number
  wantsBudget: boolean
  budgetAmount: number
}

const addMonths = (day: string, months: number) => {
  const [y, m, d] = day.split("-").map(Number)
  const date = new Date(y, m - 1 + months, d)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

/** Países que coinciden con lo escrito, sin importar tildes ni mayúsculas ("peru" encuentra Perú) */
export function matchCountries<T extends { name: string; code: string; currencyCode: string }>(regions: T[], query: string): T[] {
  const q = plain(query.trim())
  if (!q) return regions
  return regions.filter((r) => plain(r.name).includes(q) || r.code.toLowerCase() === q || r.currencyCode.toLowerCase() === q)
}

/** Cuánto hay que apartar al mes para llegar a la meta a tiempo */
export const monthlyFor = (amount: number, months: number) =>
  months > 0 ? Math.ceil((amount / months) * 100) / 100 : amount

/** Lo que se guarda: preferencias, y si el usuario lo pidió, un presupuesto y una meta */
export function buildSetup(answers: OnboardingAnswers, today: string) {
  const [year, month] = today.split("-").map(Number)
  const goal = GOALS.find((g) => g.id === answers.goal)
  return {
    preferences: {
      country_code: answers.country,
      base_currency: answers.currency,
      timezone: answers.timezone,
      onboarding_completed: true,
    },
    budget:
      answers.wantsBudget && answers.budgetAmount > 0
        ? {
            name: `Gasto del mes en ${answers.currency}`,
            amount: answers.budgetAmount,
            type: "EXPENSE",
            period: "MONTHLY",
            currencyCode: answers.currency,
            budgetYear: year,
            budgetMonth: month,
            budgetScope: "GLOBAL",
            includeCategories: [],
            autoRenew: true,
            isActive: true,
          }
        : null,
    goal:
      goal && goal.id !== "NONE" && answers.goalAmount > 0
        ? {
            name: goal.name,
            goalType: goal.goalType,
            icon: goal.icon,
            targetAmount: answers.goalAmount,
            currency: answers.currency,
            targetDate: addMonths(today, Math.max(1, answers.goalMonths)),
            priority: "HIGH",
          }
        : null,
  }
}
