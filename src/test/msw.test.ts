import { HttpResponse, http as mswHttp } from 'msw';

import { server } from './server';

describe('test setup', () => {
  it('serves mocked network responses through MSW', async () => {
    server.use(mswHttp.get('http://localhost:8080/ping', () => HttpResponse.json({ ok: true })));

    const response = await fetch('http://localhost:8080/ping');

    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});
