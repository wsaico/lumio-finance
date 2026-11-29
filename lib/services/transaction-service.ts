
import { documentColumns } from '@/lib/receipt'
import { convertAmount, getEffectiveRate, getExchangeRatesMap } from '@/lib/currency'
import { SupabaseClient } from '@supabase/supabase-js'
import { mapTransaction } from '../mappers'
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '../constants/default-categories'

export interface ProcessTransactionParams {
    userId: string
    type: 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'SAVINGS_DEPOSIT' | 'SAVINGS_WITHDRAWAL'
    accountId: string
    amount: number
    currency: string
    transactionDate: string
    description?: string
    notes?: string
    metadata?: any
    categoryId?: string
    subcategoryId?: string
    transferToAccountId?: string
    creditCardId?: string
    savingsGoalId?: string
    loanId?: string
    recurringRuleId?: string
    attachmentUrl?: string
    tags?: string[]
    isDemo?: boolean
    profileScope?: "PERSONAL" | "BUSINESS"
}

export class TransactionService {

    /**
     * El saldo de una cuenta se mueve en su propia moneda. Si el monto llega en
     * otra, se convierte con tus tasas (y se guarda el original). En una
     * transferencia entre monedas distintas, la cuenta destino recibe el monto
     * convertido: exchange_rate es destino por cada unidad de origen.
     */
    static async alignMoney(
        supabase: SupabaseClient,
        userId: string,
        input: { type: string; accountId: string; transferToAccountId?: string | null; amount: number; currency?: string | null; metadata?: any }
    ) {
        const ids = [input.accountId, input.transferToAccountId].filter(Boolean) as string[]
        const { data: accounts } = await supabase.from('accounts').select('id, currency_code').in('id', ids).eq('user_id', userId)
        const source = accounts?.find((a) => a.id === input.accountId)?.currency_code
        const target = accounts?.find((a) => a.id === input.transferToAccountId)?.currency_code
        const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d
        const result = { amount: input.amount, currency: input.currency || source || 'PEN', exchangeRate: 1, metadata: { ...(input.metadata || {}) } }
        const needsRates = (source && input.currency && input.currency !== source) || (input.type === 'TRANSFER' && source && target && source !== target)
        if (!needsRates) return result
        const rateMap = await getExchangeRatesMap(supabase, userId)

        if (source && input.currency && input.currency !== source) {
            result.metadata.originalAmount = input.amount
            result.metadata.originalCurrency = input.currency
            result.amount = round(convertAmount(input.amount, input.currency, source, rateMap))
            result.currency = source
        }
        if (input.type === 'TRANSFER' && source && target && source !== target && result.amount > 0) {
            const destination = Number(result.metadata.destinationAmount)
            result.exchangeRate = round(destination > 0 ? destination / result.amount : getEffectiveRate(source, target, rateMap).rate, 6)
            result.metadata.destinationAmount = round(result.amount * result.exchangeRate)
            result.metadata.destinationCurrency = target
        }
        return result
    }

    private static sanitizeUuid(id: any): string | null {
        if (!id || (typeof id === 'string' && id.trim() === "")) return null
        return id
    }

    public static async resolveCategory(supabase: SupabaseClient, table: string, id: string | undefined | null, userId: string, defaults: any[]) {
        if (!id) return null
        if (!id.match(/^[ebaf]100/)) return id

        const def = defaults.find(d => d.id === id)
        if (!def) return null

        const { data: existing } = await supabase
            .from(table)
            .select('id')
            .eq('user_id', userId)
            .eq('name', def.name)
            .single()

        if (existing) return existing.id

        const { data: newCat, error } = await supabase
            .from(table)
            .insert({
                user_id: userId,
                name: def.name,
                icon: def.icon,
                color: def.color
            })
            .select('id')
            .single()

        if (error) return null
        return newCat.id
    }

    /**
     * Processes a new transaction including balance updates.
     */
    static async processTransaction(supabase: SupabaseClient, params: ProcessTransactionParams) {
        const { userId, type, accountId } = params
        const money = await this.alignMoney(supabase, userId, {
            type,
            accountId,
            transferToAccountId: params.transferToAccountId,
            amount: params.amount,
            currency: params.currency,
            metadata: params.metadata,
        })
        const { amount, metadata } = money

        // 1. Resolve Category IDs - Simple pass-through as we now use DB IDs only
        let expenseCategoryId: string | null = null
        let incomeCategoryId: string | null = null

        if (type === 'EXPENSE' && params.categoryId) {
            expenseCategoryId = await this.resolveCategory(supabase, 'expense_categories', params.categoryId, userId, DEFAULT_EXPENSE_CATEGORIES)
        } else if (type === 'INCOME' && params.categoryId) {
            incomeCategoryId = await this.resolveCategory(supabase, 'income_categories', params.categoryId, userId, DEFAULT_INCOME_CATEGORIES)
        }

        // 2. Create Transaction Record
        const cleanTags = Array.isArray(params.tags)
            ? Array.from(new Set(params.tags.map((t) => String(t).trim()).filter(Boolean)))
            : []

        const insertPayload: Record<string, any> = {
            user_id: userId,
            transaction_type: type,
            account_id: accountId,
            transfer_to_account_id: this.sanitizeUuid(params.transferToAccountId),
            credit_card_id: this.sanitizeUuid(params.creditCardId),
            amount: amount,
            currency_code: money.currency,
            exchange_rate: money.exchangeRate,
            expense_category_id: this.sanitizeUuid(expenseCategoryId),
            income_category_id: this.sanitizeUuid(incomeCategoryId),
            subcategory_id: this.sanitizeUuid(params.subcategoryId),
            transaction_date: params.transactionDate,
            description: params.description,
            notes: params.notes,
            tags: cleanTags,
            metadata: params.isDemo ? { ...metadata, is_demo: true } : metadata,
            savings_goal_id: this.sanitizeUuid(params.savingsGoalId),
            loan_id: this.sanitizeUuid(params.loanId),
            recurring_rule_id: this.sanitizeUuid(params.recurringRuleId),
            attachment_url: params.attachmentUrl
        }
        if (params.profileScope) insertPayload.profile_scope = params.profileScope
        Object.assign(insertPayload, documentColumns(metadata))

        const { data: newTransaction, error: txError } = await supabase
            .from('transactions')
            .insert(insertPayload)
            .select(`
                *,
                account:accounts!transactions_account_id_fkey(name, icon, color, currency_code),
                expense_category:expense_categories(name, icon, color),
                income_category:income_categories(name, icon, color),
                subcategory:subcategories(name),
                credit_card:credit_cards(name, last_four_digits, color)
            `)
            .single()

        if (txError) throw txError

        // Apply impact
        await this.applyTransactionImpact(supabase, newTransaction)

        return mapTransaction(newTransaction)
    }

    /**
     * Reverses the balance impact of a transaction.
     */
    static async reverseTransactionImpact(supabase: SupabaseClient, transaction: any) {
        const { amount, transaction_type, account_id, transfer_to_account_id, credit_card_id, metadata } = transaction
        const mode = metadata?.mode
        const loanStatus = metadata?.loanStatus

        if (mode === 'SCHEDULED' || mode === 'UPCOMING' || loanStatus === 'PENDING') return

        // 1. Reverse Legacy Credit Card impact (table: credit_cards)
        if (credit_card_id) {
            const isPayment = metadata?.type === 'CREDIT_CARD_PAYMENT'
            const { data: card } = await supabase.from('credit_cards').select('used_balance').eq('id', credit_card_id).single()

            if (card) {
                let newUsedBalance = Number(card.used_balance)
                if (isPayment) newUsedBalance += amount
                else newUsedBalance = Math.max(0, newUsedBalance - amount)
                await supabase.from('credit_cards').update({ used_balance: newUsedBalance }).eq('id', credit_card_id)
            }
        }

        // El saldo de las cuentas (origen y destino) lo actualiza un trigger en la base de datos
    }

    /**
     * Deletes a transaction and reverses its impact.
     */
    static async deleteTransaction(supabase: SupabaseClient, transactionId: string, userId: string) {
        // 1. Get the transaction first to know what to reverse
        const { data: transaction, error: fetchError } = await supabase
            .from('transactions')
            .select('*')
            .eq('id', transactionId)
            .eq('user_id', userId)
            .single()

        if (fetchError || !transaction) throw new Error('Transaction not found or unauthorized')

        // 2. Reverse impact
        await this.reverseTransactionImpact(supabase, transaction)

        // 3. Delete record
        const { error: deleteError } = await supabase
            .from('transactions')
            .delete()
            .eq('id', transactionId)
            .eq('user_id', userId)

        if (deleteError) throw deleteError

        return { success: true }
    }

    /**
     * Updates an existing transaction by reversing old impact and applying new impact.
     */
    static async updateTransaction(supabase: SupabaseClient, transactionId: string, userId: string, updates: Partial<ProcessTransactionParams>) {
        // 1. Get old transaction
        const { data: oldTx, error: fetchError } = await supabase
            .from('transactions')
            .select('*')
            .eq('id', transactionId)
            .eq('user_id', userId)
            .single()

        if (fetchError || !oldTx) throw new Error('Transaction not found or unauthorized')

        // 2. Reverse old impact
        await this.reverseTransactionImpact(supabase, oldTx)

        // 3. Resolve Categories if updated
        const effectiveType = updates.type || oldTx.transaction_type

        // Simple pass-through using updates or fallback to old
        let expenseCategoryId = effectiveType === 'EXPENSE'
            ? (updates.categoryId ?? oldTx.expense_category_id)
            : oldTx.expense_category_id

        let incomeCategoryId = effectiveType === 'INCOME'
            ? (updates.categoryId ?? oldTx.income_category_id)
            : oldTx.income_category_id

        const money = await this.alignMoney(supabase, userId, {
            type: effectiveType,
            accountId: updates.accountId || oldTx.account_id,
            transferToAccountId: updates.transferToAccountId !== undefined ? updates.transferToAccountId : oldTx.transfer_to_account_id,
            amount: updates.amount !== undefined ? updates.amount : Number(oldTx.amount),
            currency: updates.currency || oldTx.currency_code,
            metadata: {
                ...(oldTx.metadata || {}),
                // Si cambia el monto, el destino de una transferencia se vuelve a calcular
                ...(updates.amount !== undefined ? { destinationAmount: undefined } : {}),
                ...(updates.metadata || {}),
            },
        })

        // 4. Update the transaction record
        const { data: updatedTx, error: updateError } = await supabase
            .from('transactions')
            .update({
                transaction_type: updates.type || oldTx.transaction_type,
                account_id: updates.accountId || oldTx.account_id,
                transfer_to_account_id: updates.transferToAccountId !== undefined ? this.sanitizeUuid(updates.transferToAccountId) : oldTx.transfer_to_account_id,
                credit_card_id: updates.creditCardId !== undefined ? this.sanitizeUuid(updates.creditCardId) : oldTx.credit_card_id,
                amount: money.amount,
                currency_code: money.currency,
                exchange_rate: money.exchangeRate,
                expense_category_id: effectiveType === 'TRANSFER' ? null : this.sanitizeUuid(expenseCategoryId),
                income_category_id: effectiveType === 'TRANSFER' ? null : this.sanitizeUuid(incomeCategoryId),
                subcategory_id: effectiveType === 'TRANSFER' ? null : this.sanitizeUuid(updates.subcategoryId || oldTx.subcategory_id),
                ...(updates.metadata?.profileScope
                    ? { profile_scope: updates.metadata.profileScope === 'BUSINESS' ? 'BUSINESS' : 'PERSONAL' }
                    : {}),
                ...documentColumns(updates.metadata),
                transaction_date: updates.transactionDate || oldTx.transaction_date,
                description: updates.description !== undefined ? updates.description : oldTx.description,
                notes: updates.notes !== undefined ? updates.notes : oldTx.notes,
                tags: updates.tags !== undefined
                    ? Array.from(new Set(updates.tags.map((t) => String(t).trim()).filter(Boolean)))
                    : oldTx.tags,
                metadata: money.metadata,
                savings_goal_id: updates.savingsGoalId !== undefined ? this.sanitizeUuid(updates.savingsGoalId) : oldTx.savings_goal_id,
                loan_id: updates.loanId !== undefined ? this.sanitizeUuid(updates.loanId) : oldTx.loan_id,
                recurring_rule_id: updates.recurringRuleId !== undefined ? this.sanitizeUuid(updates.recurringRuleId) : oldTx.recurring_rule_id,
                attachment_url: updates.attachmentUrl !== undefined ? updates.attachmentUrl : oldTx.attachment_url
            })
            .eq('id', transactionId)
            .select(`
                *,
                account:accounts!transactions_account_id_fkey(name, icon, color, currency_code),
                expense_category:expense_categories(name, icon, color),
                income_category:income_categories(name, icon, color),
                subcategory:subcategories(name),
                credit_card:credit_cards(name, last_four_digits, color)
            `)
            .single()

        if (updateError) throw updateError

        // 5. Apply new impact (re-using part of processTransaction logic or similar)
        // For simplicity and to avoid duplication, we'll re-apply essentially what processTransaction does manually or we could refactor more.
        // Let's call another internal helper applyTransactionImpact.
        await this.applyTransactionImpact(supabase, updatedTx)

        return mapTransaction(updatedTx)
    }

    private static async applyTransactionImpact(supabase: SupabaseClient, transaction: any) {
        const { amount, transaction_type: type, account_id: accountId, transfer_to_account_id, credit_card_id, metadata } = transaction

        if (metadata?.mode === 'SCHEDULED' || metadata?.mode === 'UPCOMING' || metadata?.loanStatus === 'PENDING') return

        // 1. Legacy Credit Card impact (table: credit_cards)
        if (credit_card_id) {
            const isPayment = metadata?.type === 'CREDIT_CARD_PAYMENT'
            const { data: card } = await supabase.from('credit_cards').select('used_balance').eq('id', credit_card_id).single()

            if (card) {
                let newUsedBalance = Number(card.used_balance)
                if (isPayment) newUsedBalance = Math.max(0, newUsedBalance - amount)
                else newUsedBalance += amount
                await supabase.from('credit_cards').update({ used_balance: newUsedBalance }).eq('id', credit_card_id)
            }
        }

        // El saldo de las cuentas lo actualiza un trigger en la base de datos

        
    }

    /**
     * Calculates the next occurrence date based on frequency and interval.
     */
    static calculateNextOccurrence(fromDate: Date, frequency: string, interval = 1): Date {
        const next = new Date(fromDate)
        const step = Math.max(1, Number(interval || 1))
        switch ((frequency || 'MONTHLY').toUpperCase()) {
            case 'DAILY':
                next.setDate(next.getDate() + step)
                break
            case 'WEEKLY':
                next.setDate(next.getDate() + step * 7)
                break
            case 'BIWEEKLY':
                next.setDate(next.getDate() + step * 14)
                break
            case 'YEARLY':
                next.setFullYear(next.getFullYear() + step)
                break
            case 'MONTHLY':
            default:
                next.setMonth(next.getMonth() + step)
                break
        }
        return next
    }

    /**
     * Creates a Recurring Rule for auto-execution or reminders.
     */
    static async createRecurringRule(supabase: SupabaseClient, params: {
        userId: string,
        accountId: string,
        transactionType: string,
        amount: number,
        currencyCode?: string,
        frequency: string, // DAILY, WEEKLY, BIWEEKLY, MONTHLY, YEARLY
        interval?: number,
        startDate: string,
        nextOccurrence?: string,
        endDate?: string | null,
        description?: string,
        expenseCategoryId?: string | null,
        incomeCategoryId?: string | null,
        subcategoryId?: string | null,
        executionMethod?: string,
        metadata?: any
    }) {
        const parsedStart = new Date(params.startDate)
        const safeStart = isNaN(parsedStart.getTime()) ? new Date() : parsedStart
        const freq = (params.frequency && params.frequency !== 'NONE' ? params.frequency : 'MONTHLY').toUpperCase()
        const step = Math.max(1, Number(params.interval || params.metadata?.recurrenceInterval || 1))

        const toDateOnly = (d: Date) =>
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

        const nextDateStr = params.nextOccurrence
            ? params.nextOccurrence.split('T')[0]
            : toDateOnly(this.calculateNextOccurrence(safeStart, freq, step))

        const endDateStr = params.endDate
            ? params.endDate.split('T')[0]
            : params.metadata?.recurrenceEndDate
              ? String(params.metadata.recurrenceEndDate).split('T')[0]
              : null

        const isExpense = params.transactionType === 'EXPENSE'
        const isIncome = params.transactionType === 'INCOME'

        const resolvedExec = params.executionMethod || 'SUBSCRIPTION|AUTO|3'

        const { data, error } = await supabase
            .from('recurring_rules')
            .insert({
                user_id: params.userId,
                rule_name: (params.description || 'Pago recurrente').slice(0, 120),
                account_id: params.accountId,
                transaction_type: params.transactionType,
                amount: params.amount,
                currency_code: params.currencyCode || 'PEN',
                frequency: freq,
                interval: step,
                start_date: toDateOnly(safeStart),
                end_date: endDateStr,
                next_occurrence: nextDateStr,
                description: params.description || null,
                expense_category_id: isExpense ? this.sanitizeUuid(params.expenseCategoryId) : null,
                income_category_id: isIncome ? this.sanitizeUuid(params.incomeCategoryId) : null,
                subcategory_id: this.sanitizeUuid(params.subcategoryId),
                last_executed_at: params.metadata?.initialPaymentState === 'PAID_TODAY' ? safeStart.toISOString() : null,
                execution_method: resolvedExec,
                is_active: true
            })
            .select()
            .single()

        if (error) {
            console.error('[CREATE_RECURRING_RULE]', error)
        }

        return data
    }
}
