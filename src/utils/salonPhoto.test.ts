import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {validPhotoSource} from './salonPhoto';

test('photo sources accept bounded re-encoded images and safe HTTPS links only',()=>{
 for(const src of ['data:image/webp;base64,UklGRg==','data:image/jpeg;base64,YQ==','https://example.com/photo.jpg'])assert.equal(validPhotoSource(src),true);
 for(const src of ['',null,'http://example.com/x','javascript:alert(1)','data:image/svg+xml;base64,YQ==','https://user:pass@example.com/x','data:image/webp;base64,'+'A'.repeat(100001),'https://example.com/'+'a'.repeat(2048)])assert.equal(validPhotoSource(src),false);
});

test('responsive WebP assets match declared pixel widths without upscaling beyond original JPGs',()=>{
 const dir = path.resolve(process.cwd(), 'src/assets/images');
 const files = fs.readdirSync(dir).filter(f => f.endsWith('.webp'));
 assert.equal(files.length, 16);
 for (const file of files) {
   const match = file.match(/-(\d+)\.webp$/);
   assert.ok(match, `Filename ${file} should end with -<width>.webp`);
   const declaredWidth = Number(match[1]);
   const buf = fs.readFileSync(path.join(dir, file));
   assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
   assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
   // VP8 lossy header width at offset 26 (14-bit little-endian)
   const actualWidth = buf.readUInt16LE(26) & 0x3fff;
   assert.equal(actualWidth, declaredWidth, `${file} actual width ${actualWidth} !== declared ${declaredWidth}`);
   if (file.startsWith('hero_salon_atelier')) {
     assert.ok(actualWidth <= 1376, 'hero image must not be upscaled beyond 1376px original');
   } else {
     assert.ok(actualWidth <= 1200, 'category image must not be upscaled beyond 1200px original');
   }
 }
});

