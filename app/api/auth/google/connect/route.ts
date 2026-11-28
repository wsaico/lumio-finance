import { createOAuth2Client } from '@/lib/google-drive';
import { resolveGoogleRedirectUri, signGoogleOAuthState } from '@/lib/google-oauth-state';
import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'];
const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.readonly'];

function resolveRequestedScopes(scopeParam?: string | null) {
    if (scopeParam === 'gmail') return GMAIL_SCOPES;
    if (scopeParam === 'all') return [...DRIVE_SCOPES, ...GMAIL_SCOPES];
    return DRIVE_SCOPES;
}

function isGoogleDriveConfigured() {
    return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

export async function GET(request: Request) {
    if (!isGoogleDriveConfigured()) {
        return NextResponse.json(
            {
                error: 'Google OAuth no configurado en el servidor (falta GOOGLE_CLIENT_ID o GOOGLE_CLIENT_SECRET).',
                code: 'GOOGLE_OAUTH_NOT_CONFIGURED',
            },
            { status: 503 }
        );
    }

    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
        return NextResponse.redirect(new URL('/login', request.url));
    }

    const { searchParams } = new URL(request.url);
    const oauth2Client = createOAuth2Client(resolveGoogleRedirectUri(request.url));
    const url = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: resolveRequestedScopes(searchParams.get('scope')),
        include_granted_scopes: true,
        prompt: 'consent',
        state: signGoogleOAuthState({ userId: user.id }),
    });

    return NextResponse.redirect(url);
}

export async function POST(request: Request) {
    if (!isGoogleDriveConfigured()) {
        return NextResponse.json(
            {
                error: 'Google OAuth no configurado en el servidor (falta GOOGLE_CLIENT_ID o GOOGLE_CLIENT_SECRET).',
                code: 'GOOGLE_OAUTH_NOT_CONFIGURED',
            },
            { status: 503 }
        );
    }

    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let redirectUri: string | undefined;
    let scopeParam: string | undefined;
    try {
        const body = await request.json();
        if (typeof body?.redirectUri === 'string') {
            redirectUri = body.redirectUri;
        }
        if (typeof body?.scope === 'string') {
            scopeParam = body.scope;
        }
    } catch {
        // Optional body
    }

    const scopes = redirectUri ? DRIVE_SCOPES : resolveRequestedScopes(scopeParam);
    const state = signGoogleOAuthState({ userId: user.id, redirectUri });
    const oauth2Client = createOAuth2Client(resolveGoogleRedirectUri(request.url));
    const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: scopes,
        // En móvil no se heredan permisos previos (p. ej. Gmail)
        include_granted_scopes: !redirectUri,
        prompt: 'consent',
        state,
    });

    return NextResponse.json({ authUrl });
}
