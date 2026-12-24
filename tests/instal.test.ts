import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { tentukanStatus } from '@/lib/instalApp';

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
  ig: 'Mozilla/5.0 (Linux; Android 14; SM-A155F; wv) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 Instagram 350',
};
const st = (ua: string, x = {}) => tentukanStatus({ terpasang: false, adaTawaran: false, ua, titikSentuh: 0, ...x });

describe('pasang aplikasi (PWA)', () => {
  it('status tombol per perangkat', () => {
    expect(st(UA.android, { adaTawaran: true })).toBe('siap');
    expect(st(UA.android)).toBe('manual');
    expect(st(UA.iphone)).toBe('ios');
    expect(st(UA.mac, { titikSentuh: 5 })).toBe('ios');
    expect(st(UA.mac)).toBe('tidak');
    expect(st(UA.ig)).toBe('dalam-app');
    expect(st(UA.android, { terpasang: true, adaTawaran: true })).toBe('terpasang');
  });
  it('manifest sah dan semua ikon ada', () => {
    const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
    expect(m.display).toBe('standalone');
    expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    for (const i of m.icons) expect(existsSync(`public${i.src}`)).toBe(true);
  });
});
