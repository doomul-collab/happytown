// 관리자 비밀번호 확인
// - 비밀번호는 Cloudflare 설정의 비밀 변수 ADMIN_PASSWORD 에만 있습니다(코드에는 없음).
// - 같은 곳에서 15분 안에 10번 틀리면 15분 동안 잠깁니다.
function same(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function checkAdmin(env, request, key) {
  const kv = env.SCHHD_KV;
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const fk = 'fail:' + ip;
  const fails = parseInt((await kv.get(fk)) || '0', 10);
  if (fails >= 10) return { ok: false, locked: true };
  if (!env.ADMIN_PASSWORD) return { ok: false, notSet: true };
  if (same(String(key || '').trim(), env.ADMIN_PASSWORD)) {
    if (fails) await kv.delete(fk);
    return { ok: true };
  }
  await kv.put(fk, String(fails + 1), { expirationTtl: 900 });
  await new Promise((r) => setTimeout(r, 800));
  return { ok: false };
}
