// 소식·자료실 저장소 (Cloudflare KV, 바인딩 이름: SCHHD_KV)
// - "notices": 글 목록(JSON 배열)
// - "file:<이름>": 첨부파일 내용, 파일 정보는 metadata 에 저장
export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

export async function readNotices(env, request) {
  const kv = env.SCHHD_KV;
  if (!kv) throw new Error('KV 저장소(SCHHD_KV)가 연결되지 않았습니다.');
  const raw = await kv.get('notices');
  if (raw) return JSON.parse(raw);
  // 처음 한 번: 예전 GitHub 저장소의 data/notices.json 을 가져와 옮깁니다.
  let seed = [];
  try {
    const r = await env.ASSETS.fetch(new URL('/data/notices.json', request.url));
    if (r.ok) seed = await r.json();
  } catch (e) {}
  await kv.put('notices', JSON.stringify(seed));
  return seed;
}

export function sortNotices(list) {
  return list.sort((a, b) =>
    ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)) || String(b.date).localeCompare(String(a.date)) || (b.id - a.id));
}

export async function writeNotices(env, list) {
  await env.SCHHD_KV.put('notices', JSON.stringify(sortNotices(list)));
}
