/** Tiny client fetch wrapper for /api/memento — throws Error(message) on failure. */
export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
	const init: RequestInit = { method, headers: {} };
	if (body instanceof FormData) init.body = body;
	else if (body !== undefined) {
		init.body = JSON.stringify(body);
		(init.headers as Record<string, string>)['Content-Type'] = 'application/json';
	}
	const res = await fetch(`/api/memento${path}`, init);
	if (!res.ok) {
		let msg = `${res.status}`;
		try {
			msg = (await res.json()).message ?? msg;
		} catch {
			/* not JSON */
		}
		throw new Error(msg);
	}
	return (res.status === 204 ? undefined : await res.json()) as T;
}
