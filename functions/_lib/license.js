// 卡密校验核心逻辑，Pages Functions 与 Worker 共用
// POST /api/activate     { code, device }  -> 激活并绑定设备（一码一用）
// GET  /api/entitlement?device=xxx         -> 查询该设备是否已解锁
// GET  /api/health                         -> 健康检查

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
};

const DEVICE_RE = /^[A-Za-z0-9_-]{8,64}$/;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  });
}

function fail(status, error, message) {
  return json({ ok: false, error, message }, status);
}

// 统一成库里存储的格式：CCS-XXXXXXXX-XXXX / CCS-VIP000001-XXXX
function normalizeLicense(raw) {
  let compact = String(raw || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (!compact) return null;
  if (!compact.startsWith('CCS')) compact = 'CCS' + compact;
  const body = compact.slice(3);
  if (!/^[0-9A-Z]{12,13}$/.test(body)) return null;
  return `CCS-${body.slice(0, -4)}-${body.slice(-4)}`;
}

async function handleActivate(request, env) {
  let payload;
  try {
    payload = await request.json();
  } catch (e) {
    return fail(400, 'BAD_REQUEST', '请求格式错误');
  }

  const code = normalizeLicense(payload.code);
  const device = String(payload.device || '').trim();

  if (!code) return fail(400, 'BAD_CODE', '激活码格式不正确');
  if (!DEVICE_RE.test(device)) return fail(400, 'BAD_DEVICE', '设备标识无效');

  const row = await env.DB.prepare(
    'SELECT code, status, device FROM licenses WHERE code = ?'
  ).bind(code).first();

  if (!row) return fail(404, 'CODE_NOT_FOUND', '激活码不存在，请检查后重试');
  if (row.status === 'revoked') return fail(403, 'CODE_REVOKED', '该激活码已被停用');

  if (row.status === 'used') {
    // 同一设备重复提交视为成功，方便用户重装/清缓存后恢复
    if (row.device === device) return json({ ok: true, pro: true });
    return fail(409, 'CODE_USED', '该激活码已被其他设备使用');
  }

  const activatedAt = new Date().toISOString();
  const result = await env.DB.prepare(
    "UPDATE licenses SET status = 'used', device = ?, activated_at = ? WHERE code = ? AND status = 'unused'"
  ).bind(device, activatedAt, code).run();

  if (!result.meta || result.meta.changes !== 1) {
    // 并发情况下被别的请求抢先激活
    return fail(409, 'CODE_USED', '该激活码已被使用');
  }

  return json({ ok: true, pro: true, activatedAt });
}

async function handleEntitlement(url, env) {
  const device = String(url.searchParams.get('device') || '').trim();
  if (!DEVICE_RE.test(device)) return fail(400, 'BAD_DEVICE', '设备标识无效');

  const row = await env.DB.prepare(
    "SELECT code, activated_at FROM licenses WHERE device = ? AND status = 'used' LIMIT 1"
  ).bind(device).first();

  if (!row) return json({ ok: true, pro: false });
  return json({ ok: true, pro: true, activatedAt: row.activated_at });
}

export async function handleLicenseRequest(request, env) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const path = url.pathname;

  try {
    if (path === '/api/health') {
      return json({ ok: true, service: 'cchar-license' });
    }
    if (path === '/api/activate' && request.method === 'POST') {
      return await handleActivate(request, env);
    }
    if (path === '/api/entitlement' && request.method === 'GET') {
      return await handleEntitlement(url, env);
    }
    return fail(404, 'NOT_FOUND', '接口不存在');
  } catch (err) {
    console.error('license api error', err);
    return fail(500, 'SERVER_ERROR', '服务异常，请稍后重试');
  }
}
