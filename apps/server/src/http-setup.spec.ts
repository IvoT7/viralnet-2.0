import { readFileSync } from 'node:fs';
import { corsOrigins, trustProxyHops } from './http-setup.js';

describe('corsOrigins', () => {
  const matches = (origins: (string | RegExp)[], origin: string) =>
    origins.some((o) =>
      typeof o === 'string' ? o === origin : o.test(origin),
    );

  it('allows only localhost when CORS_ORIGINS is not set', () => {
    const origins = corsOrigins({});
    expect(matches(origins, 'http://localhost:4200')).toBe(true);
    expect(matches(origins, 'http://127.0.0.1:4200')).toBe(true);
    expect(matches(origins, 'https://viralnet-mk.netlify.app')).toBe(false);
  });

  it('adds the listed sites, trims spaces and trailing slashes, and supports * for one name part', () => {
    const origins = corsOrigins({
      CORS_ORIGINS:
        ' https://viralnet-mk.netlify.app/ ,https://*--viralnet-mk.netlify.app,',
    });
    expect(matches(origins, 'https://viralnet-mk.netlify.app')).toBe(true);
    expect(
      matches(origins, 'https://deploy-preview-12--viralnet-mk.netlify.app'),
    ).toBe(true);
    expect(matches(origins, 'https://a.b--viralnet-mk.netlify.app')).toBe(
      false,
    );
    expect(matches(origins, 'https://xviralnet-mk.netlify.app')).toBe(false);
  });

  it('allows the website and its pull request previews on Render, with the value from render.yaml', () => {
    const yaml = readFileSync(
      new URL('../../../render.yaml', import.meta.url),
      'utf8',
    );
    const value = /key: CORS_ORIGINS\s+value: (\S+)/.exec(yaml)?.[1];
    const origins = corsOrigins({ CORS_ORIGINS: value });
    for (const allowed of [
      'https://viralnet-mk.onrender.com',
      'https://viralnet-mk-pr-24.onrender.com',
      'https://viralnet-mk.netlify.app',
      'https://deploy-preview-23--viralnet-mk.netlify.app',
    ]) {
      expect(matches(origins, allowed)).toBe(true);
    }
    for (const refused of [
      'https://other-site.onrender.com',
      'https://viralnet-mk-pr-24.evil.example',
      'https://viralnet-mk-pr-24.evil.onrender.com',
      'http://viralnet-mk.onrender.com',
    ]) {
      expect(matches(origins, refused)).toBe(false);
    }
  });
});

describe('trustProxyHops', () => {
  it('is 0 unless TRUST_PROXY is a positive whole number', () => {
    expect(trustProxyHops({})).toBe(0);
    expect(trustProxyHops({ TRUST_PROXY: '0' })).toBe(0);
    expect(trustProxyHops({ TRUST_PROXY: 'yes' })).toBe(0);
    expect(trustProxyHops({ TRUST_PROXY: '-1' })).toBe(0);
    expect(trustProxyHops({ TRUST_PROXY: '1' })).toBe(1);
    expect(trustProxyHops({ TRUST_PROXY: '2' })).toBe(2);
  });
});
