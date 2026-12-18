import { handleDrive } from '../src/worker.mjs';

const mediaPath = /^\/api\/(?:cover|media)\/[A-Za-z0-9_-]{10,128}$/;
const fileId = /^[A-Za-z0-9_-]{10,128}$/;

export default {
  fetch(request) {
    const url = new URL(request.url);
    let path = url.pathname;
    // Accept both the original public URL and Vercel's rewritten function URL.
    if (path === '/api/drive') {
      const route = url.searchParams.get('_route');
      const id = url.searchParams.get('_id') || '';
      if (route === 'clips') path = '/api/clips';
      else if ((route === 'media' || route === 'cover') && fileId.test(id)) path = '/api/' + route + '/' + id;
    }
    if (path !== '/api/clips' && !mediaPath.test(path)) {
      return Response.json({ error: 'Not found' }, { status: 404 });
    }
    url.pathname = path;
    url.searchParams.delete('_route');
    url.searchParams.delete('_id');
    // The shared handler validates Drive folder membership and forwards byte ranges.
    return handleDrive(new Request(url, { method: request.method, headers: request.headers }));
  }
};
