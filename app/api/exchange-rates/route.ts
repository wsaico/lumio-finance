export const dynamic = 'force-dynamic';
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

// GET: Fetch all current exchange rates
export async function GET(req: Request) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return new NextResponse('Unauthorized', { status: 401 })
        }

        // Get latest rates for each currency pair
        const { data: rates, error } = await supabase
            .from('exchange_rates')
            .select('*')
            .order('effective_date', { ascending: false })

        if (error) throw error

        // Group by currency pair and get latest
        const latestRates = rates?.reduce((acc: any[], rate: any) => {
            // La última propia y la última común de cada par; la app elige la propia
            const key = (r: any) => `${r.from_currency}_${r.to_currency}_${r.user_id ? "own" : "common"}`
            if (!acc.find((r: any) => key(r) === key(rate))) {
                acc.push(rate)
            }
            return acc
        }, [])

        return NextResponse.json(latestRates || [])

    } catch (error: any) {
        // Next.js dynamic usage error detection - MUST re-throw immediately and silently
        if (error && (error.digest === 'DYNAMIC_SERVER_USAGE' || String(error).includes('Dynamic server usage'))) {
            throw error;
        }

        console.error('[EXCHANGE_RATES_GET]', error)
        return NextResponse.json({ error: 'Internal Error' }, { status: 500 })
    }
}

// POST: Update or create exchange rate
export async function POST(req: Request) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return new NextResponse('Unauthorized', { status: 401 })
        }

        const body = await req.json()
        const { from_currency, to_currency } = body
        const rate = Number(body.rate)
        const source = body.source === 'API' ? 'API' : 'MANUAL'

        if (!from_currency || !to_currency || !Number.isFinite(rate)) {
            return new NextResponse('Missing required fields', { status: 400 })
        }

        if (rate <= 0) {
            return new NextResponse('Rate must be greater than 0', { status: 400 })
        }

        if (from_currency === to_currency) {
            return new NextResponse('Cannot convert currency to itself', { status: 400 })
        }

        // Insert new rate
        const { data: newRate, error } = await supabase
            .from('exchange_rates')
            .insert({
                user_id: user.id,
                from_currency: String(from_currency).toUpperCase(),
                to_currency: String(to_currency).toUpperCase(),
                rate,
                source,
                effective_date: new Date().toISOString()
            })
            .select()
            .single()

        if (error) throw error

        return NextResponse.json(newRate)

    } catch (error: any) {
        // Next.js dynamic usage error detection - MUST re-throw immediately and silently
        if (error && (error.digest === 'DYNAMIC_SERVER_USAGE' || String(error).includes('Dynamic server usage'))) {
            throw error;
        }

        console.error('[EXCHANGE_RATES_POST]', error)
        return NextResponse.json({ error: 'Internal Error' }, { status: 500 })
    }
}
