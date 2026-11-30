// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { fetchLinkedinPhoto } from './photos';

const URL_OK = 'https://media.licdn.com/dms/image/v2/x/profile-displayphoto-shrink_400_400/0?e=1&t=y';

describe('LinkedIn profile photo', () => {
	it('only fetches from LinkedIn’s image CDN', async () => {
		const f = vi.fn();
		await expect(fetchLinkedinPhoto('https://evil.example/x.jpg', f)).rejects.toMatchObject({ status: 400 });
		await expect(fetchLinkedinPhoto('http://media.licdn.com/x.jpg', f)).rejects.toMatchObject({ status: 400 });
		expect(f).not.toHaveBeenCalled();
	});
	it('no redirects; an expired link is a clear error', async () => {
		const f = vi.fn(async (_u: string, _o?: RequestInit) => new Response('', { status: 403 }));
		await expect(fetchLinkedinPhoto(URL_OK, f as unknown as typeof fetch)).rejects.toMatchObject({ status: 502 });
		expect(f.mock.calls[0][1]).toMatchObject({ redirect: 'error' });
	});
	it('hands back the image as a file for storePhoto', async () => {
		const f = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } }));
		const file = await fetchLinkedinPhoto(URL_OK, f as unknown as typeof fetch);
		expect(file.size).toBe(3);
		expect(file.type).toBe('image/jpeg');
	});
	it('refuses a huge one', async () => {
		const f = vi.fn(async () => new Response('x', { headers: { 'content-length': String(50 * 1024 * 1024) } }));
		await expect(fetchLinkedinPhoto(URL_OK, f as unknown as typeof fetch)).rejects.toMatchObject({ status: 400 });
	});
});
