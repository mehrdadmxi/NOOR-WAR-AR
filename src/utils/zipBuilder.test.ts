import test from 'node:test';
import assert from 'node:assert/strict';
import { createZipBlob } from './zipBuilder';

test('createZipBlob produces valid PKZIP headers and entry names', async () => {
  const blob = createZipBlob([
    { path: 'Assets/NOOR_WAR/Test.cs', content: 'public class Test {}' },
    { path: 'Assets/NOOR_WAR/Readme.md', content: '# NOOR WAR AR' },
  ]);
  const buf = new Uint8Array(await blob.arrayBuffer());
  // Local file header signature PK\x03\x04
  assert.equal(buf[0], 0x50);
  assert.equal(buf[1], 0x4b);
  assert.equal(buf[2], 0x03);
  assert.equal(buf[3], 0x04);

  // End of central directory signature PK\x05\x06 at end-22
  const eocdOffset = buf.length - 22;
  assert.equal(buf[eocdOffset], 0x50);
  assert.equal(buf[eocdOffset + 1], 0x4b);
  assert.equal(buf[eocdOffset + 2], 0x05);
  assert.equal(buf[eocdOffset + 3], 0x06);

  const text = new TextDecoder().decode(buf);
  assert.ok(text.includes('Assets/NOOR_WAR/Test.cs'));
  assert.ok(text.includes('Assets/NOOR_WAR/Readme.md'));
});
