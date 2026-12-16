// 관리 페이지(/admin)용 서버: POST /api/admin
// 요청: { key: 관리자 비밀번호, action: 'login' | 'list' | 'save' | 'delete' | 'upload', ... }
import { json, readNotices, writeNotices, sortNotices } from '../_lib/store.js';
import { checkAdmin } from '../_lib/auth.js';

const TYPES = ['공지', '소식', '자료'];
const MAX_FILE = 20 * 1024 * 1024;

export async function onRequestPost({ request, env }) {
  if (!env.SCHHD_KV) return json({ ok: false, error: '저장소가 아직 연결되지 않았습니다. Cloudflare 설정을 확인하세요.' }, 500);
  const body = await request.json().catch(() => ({}));
  const auth = await checkAdmin(env, request, body.key);
  if (auth.locked) return json({ ok: false, error: '비밀번호를 여러 번 틀려 15분 동안 잠겼습니다. 잠시 후 다시 시도하세요.' }, 429);
  if (auth.notSet) return json({ ok: false, error: '관리자 비밀번호가 아직 설정되지 않았습니다. (Cloudflare의 ADMIN_PASSWORD)' }, 500);
  if (!auth.ok) return json({ ok: false, error: '비밀번호가 맞지 않습니다.' }, 403);

  try {
    const a = body.action;
    if (a === 'login' || a === 'list') {
      return json({ ok: true, notices: sortNotices(await readNotices(env, request)) });
    }

    if (a === 'inquiries') {
      const list = JSON.parse((await env.SCHHD_KV.get('inquiries')) || '[]');
      return json({ ok: true, inquiries: list });
    }

    if (a === 'inquiryUpdate' || a === 'inquiryDelete') {
      const list = JSON.parse((await env.SCHHD_KV.get('inquiries')) || '[]');
      const i = list.findIndex((x) => x.id === body.id);
      if (i < 0) return json({ ok: false, error: '문의를 찾을 수 없습니다.' });
      if (a === 'inquiryDelete') list.splice(i, 1);
      else {
        if (['new', 'done', 'archive'].includes(body.status)) list[i].status = body.status;
        if (typeof body.memo === 'string') list[i].memo = body.memo.slice(0, 3000);
      }
      await env.SCHHD_KV.put('inquiries', JSON.stringify(list));
      return json({ ok: true, inquiries: list });
    }

    if (a === 'upload') {
      // { name, type, data: base64 }
      const name = String(body.name || 'file').slice(0, 120);
      const bin = Uint8Array.from(atob(String(body.data || '')), (c) => c.charCodeAt(0));
      if (!bin.length) return json({ ok: false, error: '빈 파일입니다.' });
      if (bin.length > MAX_FILE) return json({ ok: false, error: name + ': 20MB 이하 파일만 올릴 수 있습니다.' });
      const safe = name.replace(/[^\w.\-가-힣]/g, '_');
      const id = Date.now() + '-' + safe;
      await env.SCHHD_KV.put('file:' + id, bin, { metadata: { name, type: String(body.type || 'application/octet-stream') } });
      return json({ ok: true, file: { name, path: '/api/files/' + encodeURIComponent(id) } });
    }

    if (a === 'save') {
      const n = body.notice || {};
      const title = String(n.title || '').trim();
      const date = String(n.date || '');
      if (!title) return json({ ok: false, error: '제목을 입력하세요.' });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ ok: false, error: '날짜를 확인하세요.' });
      const list = await readNotices(env, request);
      const fields = {
        type: TYPES.includes(n.type) ? n.type : '공지',
        title, date, pinned: !!n.pinned
      };
      const files = Array.isArray(n.files) ? n.files.filter((f) => f && f.name && f.path).map((f) => ({ name: String(f.name), path: String(f.path) })) : [];
      if (n.id) {
        const cur = list.find((x) => x.id === n.id);
        if (!cur) return json({ ok: false, error: '수정할 글을 찾을 수 없습니다.' });
        Object.assign(cur, fields);
        if (!cur.link) cur.content = String(n.content || '');
        cur.files = files;
      } else {
        list.push({ id: Date.now(), ...fields, content: String(n.content || ''), files });
      }
      await writeNotices(env, list);
      return json({ ok: true, notices: sortNotices(list) });
    }

    if (a === 'delete') {
      const list = await readNotices(env, request);
      const cur = list.find((x) => x.id === body.id);
      if (!cur) return json({ ok: false, error: '삭제할 글을 찾을 수 없습니다.' });
      for (const f of cur.files || []) {
        const m = /^\/api\/files\/(.+)$/.exec(f.path || '');
        if (m) await env.SCHHD_KV.delete('file:' + decodeURIComponent(m[1]));
      }
      const rest = list.filter((x) => x.id !== body.id);
      await writeNotices(env, rest);
      return json({ ok: true, notices: sortNotices(rest) });
    }

    return json({ ok: false, error: '알 수 없는 요청입니다.' }, 400);
  } catch (e) {
    return json({ ok: false, error: '처리하지 못했습니다: ' + String(e.message || e) }, 500);
  }
}
