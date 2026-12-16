import { describe, expect, it } from 'vitest';
import { exerciseMotion, exerciseThumbnail, lacksVideoTransparency } from '#lib/fitness/exerciseMotion.ts';

const UA = {
	chrome: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
	androidApp: 'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36',
	firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0',
	macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
	iPhone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
	iPhoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1',
	iPhoneFirefox: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/145.0 Mobile/15E148 Safari/605.1.15'
};

const hashes = {
	'/fitness/motion/pull-up.webm': 'aaa',
	'/fitness/motion/icons.svg': 'ddd',
	'/fitness/motion/pull-up-light.mp4': 'bbb',
	'/fitness/motion/pull-up-dark.mp4': 'ccc'
};

describe('exerciseMotion', () => {
	it('knows WebKit from the browsers that only claim to be it', () => {
		for (const ua of [UA.macSafari, UA.iPhone, UA.iPhoneChrome, UA.iPhoneFirefox]) expect(lacksVideoTransparency(ua)).toBe(true);
		for (const ua of [UA.chrome, UA.androidApp, UA.firefox, null]) expect(lacksVideoTransparency(ua)).toBe(false);
	});

	it('gives the transparent loop, and one per theme to WebKit, with the hash in the URL', () => {
		expect(exerciseMotion('pull-up', UA.firefox, hashes)).toEqual({ transparent: '/fitness/motion/pull-up.webm?v=aaa' });
		expect(exerciseMotion('pull-up', UA.iPhone, hashes)).toEqual({
			light: '/fitness/motion/pull-up-light.mp4?v=bbb',
			dark: '/fitness/motion/pull-up-dark.mp4?v=ccc'
		});
	});

	it('finds the thumbnail', () => {
		const icons = { 'pull-up': { figure: 'M0 0z' } };
		expect(exerciseThumbnail('pull-up', icons, hashes)).toBe('/fitness/motion/icons.svg?v=ddd#pull-up');
		expect(exerciseThumbnail('running', icons, hashes)).toBeNull();
		expect(exerciseThumbnail('pull-up', icons, {})).toBeNull();
	});

	it('has nothing for an exercise without a loop', () => {
		expect(exerciseMotion('running', UA.chrome, hashes)).toBeNull();
		expect(exerciseMotion('constructor', UA.iPhone, {})).toBeNull();
	});
});
