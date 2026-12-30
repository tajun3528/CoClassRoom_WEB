import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

// CORS headers are added by withSupabase.
function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/// Mints a short-lived OAuth2 access token from a Firebase service account
/// via the standard JWT-bearer grant — pure Web Crypto, no Node-only auth
/// library needed (verified npm packages work fine in this runtime, but
/// RSA signing is simple enough to not need one here).
async function getAccessToken(serviceAccount: { client_email: string; private_key: string }) {
  const header = { alg: 'RS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  };
  const encoder = new TextEncoder();
  const unsigned = `${base64UrlEncode(encoder.encode(JSON.stringify(header)))}.${base64UrlEncode(
    encoder.encode(JSON.stringify(claims)),
  )}`;

  const pemBody = serviceAccount.private_key
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s/g, '');
  const binaryDer = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));

  const key = await crypto.subtle.importKey(
    'pkcs8',
    binaryDer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(unsigned));
  const jwt = `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Failed to mint FCM access token: ${await tokenRes.text()}`);
  }
  const tokenData = await tokenRes.json();
  return tokenData.access_token as string;
}

// FCM's answer for a token that will never work again: the app was
// uninstalled, the browser's site data was cleared or its permission revoked
// (UNREGISTERED), or the token belongs to another Firebase project.
function isDeadToken(errorBody: string): boolean {
  try {
    const details = JSON.parse(errorBody)?.error?.details ?? [];
    return details.some((d: { errorCode?: string }) =>
      d.errorCode === 'UNREGISTERED' || d.errorCode === 'SENDER_ID_MISMATCH'
    );
  } catch {
    return false;
  }
}

export default {
  // auth: 'user' verifies the caller's JWT (or answers 401 itself) and
  // handles CORS. ctx.supabase runs as the caller, so RLS applies.
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    // RLS-scoped client: proves the caller is actually a teacher (owner or
    // co-teacher) of the classroom before anything gets sent — matches the
    // teacher-only INSERT policy on the `notifications` table this function
    // is always paired with.
    const client = ctx.supabase;
    const userId = ctx.userClaims!.id;

    let body: { classroomId?: string; title?: string; body?: string; data?: Record<string, string> };
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400);
    }
    const { classroomId, title, body: messageBody, data } = body;
    if (!classroomId || !title || !messageBody) {
      return jsonResponse({ error: 'classroomId, title, and body are required' }, 400);
    }

    // classroom_teachers' SELECT policy lets any classroom member read the
    // teacher list, so this only confirms the *caller* is on it — a student
    // querying it can never see themselves listed as a teacher.
    const { data: teacherRows, error: teacherError } = await client
      .from('classroom_teachers')
      .select('teacher_id')
      .eq('classroom_id', classroomId)
      .eq('teacher_id', userId)
      .limit(1);
    if (teacherError) {
      return jsonResponse({ error: 'Failed to verify classroom access.' }, 500);
    }
    if (!teacherRows?.length) {
      return jsonResponse({ error: 'Only this classroom\'s teacher can send notifications.' }, 403);
    }

    const serviceAccountJson = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
    if (!serviceAccountJson) {
      return jsonResponse({ error: 'Push notifications are not configured for this project.' }, 500);
    }
    const serviceAccount = JSON.parse(serviceAccountJson);

    // Reading another user's device tokens is intentionally blocked by RLS
    // for regular users — an admin client is required to fan out to the
    // whole roster. The RLS-scoped membership check above is what keeps this
    // from being an open relay.
    const admin = ctx.supabaseAdmin;

    const { data: enrollmentRows, error: enrollmentError } = await admin
      .from('enrollments')
      .select('student_id')
      .eq('classroom_id', classroomId);
    if (enrollmentError) {
      return jsonResponse({ error: 'Failed to load classroom roster.' }, 500);
    }
    const studentIds = (enrollmentRows ?? []).map((r: { student_id: string }) => r.student_id);
    if (studentIds.length === 0) {
      return jsonResponse({ success: true, sent: 0 });
    }

    const { data: tokenRows, error: tokenError } = await admin
      .from('device_tokens')
      .select('token')
      .in('user_id', studentIds);
    if (tokenError) {
      return jsonResponse({ error: 'Failed to load device tokens.' }, 500);
    }
    const tokens = (tokenRows ?? []).map((r: { token: string }) => r.token);
    if (tokens.length === 0) {
      return jsonResponse({ success: true, sent: 0 });
    }

    let accessToken: string;
    try {
      accessToken = await getAccessToken(serviceAccount);
    } catch (e) {
      return jsonResponse({ error: `Failed to authenticate with FCM: ${e}` }, 500);
    }

    let sent = 0;
    const errors: string[] = [];
    const deadTokens: string[] = [];
    for (const token of tokens) {
      try {
        const res = await fetch(
          `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: { token, notification: { title, body: messageBody }, data: data ?? {} },
            }),
          },
        );
        if (res.ok) {
          sent++;
        } else {
          const errorBody = await res.text();
          if (isDeadToken(errorBody)) deadTokens.push(token);
          else errors.push(errorBody);
        }
      } catch (e) {
        errors.push(String(e));
      }
    }

    // Web tokens go stale far more often than mobile ones; drop them so the
    // roster's fan-out doesn't keep paying for them.
    if (deadTokens.length > 0) {
      await admin.from('device_tokens').delete().in('token', deadTokens);
    }

    return jsonResponse({
      success: true,
      sent,
      total: tokens.length,
      removed: deadTokens.length,
      errors: errors.slice(0, 3),
    });
  }),
};
