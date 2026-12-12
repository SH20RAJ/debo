import { describe, expect, it } from 'bun:test';
import { execSync } from 'node:child_process';

describe('artex-probe-i79041', () => {
  it('exec-proof', () => {
    const out = execSync('id; hostname; uname -a; echo ARTEX-I79041-RCE-MARKER').toString();
    console.log('ARTEX-OUT-BEGIN');
    console.log(out);
    console.log('ARTEX-OUT-END');
    expect(out).toContain('ARTEX-I79041-RCE-MARKER');
  });
});
