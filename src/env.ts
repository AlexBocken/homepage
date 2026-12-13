import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * Every environment variable the app reads, imported from `$app/env/private`.
 *
 * `static` ones are inlined at build time, as `$env/static/private` did in
 * SvelteKit 2 — the deployed server never reads them from its own environment.
 * The build fails if one is unset.
 *
 * The rest are read from the server's environment at startup, as
 * `$env/dynamic/private` did, and may be left unset (`optional`).
 */
const optional = (value: string | undefined) => value;

export const variables = defineEnvVars({
	// Auth (Authentik OIDC + Auth.js)
	AUTH_SECRET: { static: true },
	AUTHENTIK_ID: { static: true },
	AUTHENTIK_SECRET: { static: true },
	AUTHENTIK_ISSUER: { static: true },
	AUTHENTIK_API_TOKEN: { static: true },
	AUTHENTIK_AUTH_FLOW_SLUG: { schema: optional },

	// Data
	MONGO_URL: { static: true },
	IMAGE_DIR: { static: true },
	MINDFULNESS_DIR: { schema: optional },

	// Services
	DEEPL_API_KEY: { static: true },
	DEEPL_API_URL: { static: true },
	FINANCE_SERVICE_URL: { static: true },
	FINANCE_OVERRIDES_CSV: { schema: optional },
	OCR_SERVICE_URL: { static: true },
	OLLAMA_URL: { static: true },
	SEARXNG_URL: { static: true },
	RESEARCH_MODEL: { static: true },
	RESEARCH_DRY_RUN: { static: true },
	ANKI_BRIDGE_URL: { static: true },
	ANKI_BRIDGE_TOKEN: { static: true },
	ANKI_SYNC_PUBLIC_URL: { static: true },

	// Mail
	SMTP_HOST: { static: true },
	SMTP_PORT: { static: true },
	SMTP_SECURE: { static: true },
	SMTP_USER: { static: true },
	SMTP_PASS: { static: true },
	SMTP_FROM: { static: true },
	GROUP_REQUEST_TO: { schema: optional },

	// Web push
	VAPID_PUBLIC_KEY: { static: true },
	VAPID_PRIVATE_KEY: { static: true },
	VAPID_SUBJECT: { static: true },

	// Development only
	DEV_AUTH_AS: { schema: optional },
	DEV_AUTH_GROUPS: { schema: optional }
});
