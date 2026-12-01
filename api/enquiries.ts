export async function POST(request: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const lead = (body.lead ?? body) as Record<string, unknown>;
  const visitorName = typeof lead.visitorName === 'string' ? lead.visitorName.trim() : '';
  const visitorPhone = typeof lead.visitorPhone === 'string' ? lead.visitorPhone.trim() : '';
  const visitorEmail = typeof lead.visitorEmail === 'string' ? lead.visitorEmail.trim() : '';

  if (!visitorName || (!visitorPhone && !visitorEmail)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'visitorName and phone/email are required' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const webhookUrl = process.env.CRM_WEBHOOK_URL?.trim();
  const webhookSecret = process.env.CRM_WEBHOOK_SECRET?.trim();
  const receivedAt = new Date().toISOString();

  if (!webhookUrl) {
    return new Response(
      JSON.stringify({
        ok: true,
        delivered: false,
        mode: 'server_unconfigured',
        receivedAt,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }

  try {
    const upstream = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(webhookSecret ? { Authorization: `Bearer ${webhookSecret}` } : {}),
      },
      body: JSON.stringify({
        source: 'elevate-spatial-platform',
        receivedAt,
        lead,
      }),
    });

    return new Response(
      JSON.stringify({
        ok: upstream.ok,
        delivered: upstream.ok,
        upstreamStatus: upstream.status,
        mode: upstream.ok ? 'webhook_forwarded' : 'webhook_upstream_error',
        receivedAt,
      }),
      {
        status: upstream.ok ? 200 : 502,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        delivered: false,
        mode: 'webhook_network_error',
        error: String(err),
        receivedAt,
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    );
  }
}
