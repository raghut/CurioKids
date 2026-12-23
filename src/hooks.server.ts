import { redirect, json } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit';
import { isContentApi } from '$lib/offline/cacheRules';
import { COOKIE_NAME, verifyAdminCookie, isAdminConfigured } from '$lib/server/adminAuth';

const LOGIN_PATH = '/admin/login';

export const handle: Handle = async ({ event, resolve }) => {
	const { pathname } = event.url;
	const isAdminArea = pathname.startsWith('/admin') || pathname.startsWith('/api/admin');

	if (isAdminArea) {
		// Admin must be explicitly enabled; never silently open.
		if (!isAdminConfigured()) {
			return json(
				{ error: 'not_configured', message: 'Admin is not set up on this deployment.' },
				{ status: 503 }
			);
		}

		const authed = verifyAdminCookie(event.cookies.get(COOKIE_NAME));
		event.locals.admin = authed;

		const isLogin = pathname === LOGIN_PATH || pathname.startsWith('/admin/login');
		if (!authed && !isLogin) {
			if (pathname.startsWith('/api/admin')) {
				return json({ error: 'unauthorized', message: 'Please log in.' }, { status: 401 });
			}
			throw redirect(303, LOGIN_PATH);
		}
		// Already logged in and navigating to the login page → send to dashboard.
		// Only for GET: a POST here is the logout form action, which must run.
		if (authed && isLogin && event.request.method === 'GET') {
			throw redirect(303, '/admin');
		}
	}

	const response = await resolve(event);
	// The store app's pages live on the phone, so its reads are cross-origin. These APIs are
	// already public and read no cookies, so any origin may read them.
	if (event.request.method === 'GET' && isContentApi(pathname)) {
		response.headers.set('access-control-allow-origin', '*');
	}
	return response;
};
