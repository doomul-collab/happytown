// 홈페이지 문의·신청 저장: POST /api/inquiry (누구나 호출, 관리자 페이지 '문의·신청함'에서 확인)
// - Formspree 메일 알림은 그대로 두고, 같은 내용을 여기에도 저장합니다.
// - 스팸 방지: 숨은 칸(website)이 채워지면 저장하지 않고, 같은 곳에서 1시간에 5건까지만 받습니다.
const ALLOWED = ['https://schhd.com', 'https://www.schhd.com', 'https://happytown-8w0.pages.dev'];

function cors(request) {
  const o = request.headers.get('origin') || '';
  const ok = ALLOWED.includes(o) || /^https:\/\/[a-z0-9-]+\.happytown-8w0\.pages\.dev$/.test(o);
  return ok ? { 'access-control-allow-origin': o, 'access-control-allow-methods': 'POST, OPTIONS',
                'access-control-allow-headers': 'content-type', 'vary': 'origin' } : {};
}
function json(request, data, status = 200) {
  return new Response(JSON.stringify(data), { status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors(request) } });
}
const clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

export async function onRequestOptions({ request }) {
  return new Response(null, { status: 204, headers: cors(request) });
}

export async function onRequestPost({ request, env }) {
  const kv = env.SCHHD_KV;
  if (!kv) return json(request, { ok: false }, 500);
  let b = {};
  const ct = request.headers.get('content-type') || '';
  try {
    if (ct.includes('application/json')) b = await request.json();
    else Object.fromEntries && (b = Object.fromEntries(await request.formData()));
  } catch (e) { return json(request, { ok: false, error: 'bad request' }, 400); }

  if (clip(b.website, 200)) return json(request, { ok: true }); // 숨은 칸: 로봇이면 조용히 무시

  const name = clip(b.name, 60), email = clip(b.email, 120), content = clip(b.content, 5000);
  if (!name || !email || !content) return json(request, { ok: false, error: '이름, 이메일, 문의 내용을 입력해 주세요.' }, 400);

  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const rk = 'inqrate:' + ip;
  const n = parseInt((await kv.get(rk)) || '0', 10);
  if (n >= 5) return json(request, { ok: false, error: 'too many' }, 429);
  await kv.put(rk, String(n + 1), { expirationTtl: 3600 });

  const item = {
    id: Date.now() * 1000 + Math.floor(Math.random() * 1000),
    at: new Date().toISOString(),
    kind: ['제휴문의','교육신청','출판신청'].includes(b.kind) ? b.kind : '제휴문의',
    name, org: clip(b.org, 100), phone: clip(b.phone, 40), email, content,
    status: 'new', memo: ''
  };
  const list = JSON.parse((await kv.get('inquiries')) || '[]');
  list.unshift(item);
  await kv.put('inquiries', JSON.stringify(list.slice(0, 2000)));
  return json(request, { ok: true });
}
