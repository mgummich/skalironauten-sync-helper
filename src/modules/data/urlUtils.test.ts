import { describe, expect, it } from 'vitest';
import { safeHttpUrl } from './urlUtils';

describe('safeHttpUrl', () => {
  it('allows http and https URLs and rejects unsafe schemes or malformed strings', () => {
    expect(safeHttpUrl('https://example.com/path?a=1')).toBe('https://example.com/path?a=1');
    expect(safeHttpUrl('  http://localhost:3000/test  ')).toBe('http://localhost:3000/test');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeHttpUrl('https://example.com/with space')).toBeNull();
    expect(safeHttpUrl('')).toBeNull();
    expect(safeHttpUrl(undefined)).toBeNull();
  });
});
