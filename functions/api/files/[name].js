// 첨부파일 내려받기: GET /api/files/<이름>
export async function onRequestGet({ params, env }) {
  let name = String(params.name || '');
  try { name = decodeURIComponent(name); } catch (e) {}
  const { value, metadata } = await env.SCHHD_KV.getWithMetadata('file:' + name, { type: 'arrayBuffer' });
  if (!value) return new Response('파일을 찾을 수 없습니다.', { status: 404 });
  const orig = (metadata && metadata.name) || name;
  return new Response(value, {
    headers: {
      'content-type': (metadata && metadata.type) || 'application/octet-stream',
      'content-disposition': "inline; filename*=UTF-8''" + encodeURIComponent(orig),
      'cache-control': 'public, max-age=86400'
    }
  });
}
