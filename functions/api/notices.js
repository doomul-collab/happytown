// 누구나 볼 수 있는 소식·자료실 목록: GET /api/notices
import { json, readNotices, sortNotices } from '../_lib/store.js';

export async function onRequestGet({ request, env }) {
  try {
    return json(sortNotices(await readNotices(env, request)));
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
}
