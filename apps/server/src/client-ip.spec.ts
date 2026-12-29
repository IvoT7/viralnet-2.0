import { clientIp, clientIpHeader, clientIpSource } from './client-ip.js';

describe('clientIp (rate-limit key) (NFR-05)', () => {
  const env = { CLIENT_IP_HEADER: 'CF-Connecting-IP ' };

  it('reads the header name from CLIENT_IP_HEADER, in lower case', () => {
    expect(clientIpHeader({})).toBeNull();
    expect(clientIpHeader({ CLIENT_IP_HEADER: ' ' })).toBeNull();
    expect(clientIpHeader(env)).toBe('cf-connecting-ip');
  });

  it('uses the configured header and ignores X-Forwarded-For', () => {
    const req = {
      ip: '10.0.0.1',
      headers: {
        'cf-connecting-ip': ' 203.0.113.7 ',
        'x-forwarded-for': '1.2.3.4',
      },
    };
    expect(clientIp(req, env)).toBe('203.0.113.7');
    expect(clientIpSource(req, env)).toBe('header');
  });

  it('falls back to req.ip when the header is missing or not configured', () => {
    expect(clientIp({ ip: '10.0.0.1', headers: {} }, env)).toBe('10.0.0.1');
    expect(clientIpSource({ ip: '10.0.0.1', headers: {} }, env)).toBe(
      'connection',
    );
    expect(
      clientIp(
        { ip: '10.0.0.1', headers: { 'cf-connecting-ip': '203.0.113.7' } },
        {},
      ),
    ).toBe('10.0.0.1');
    expect(clientIp({ headers: {} }, {})).toBe('unknown');
  });
});
