import assert from 'node:assert/strict';
import { crc32, inflateSync } from 'node:zlib';

// Validate the actual fixed RGB fixture, including every row and every chunk.
export function checkProbePng(base64) {
    const png = Buffer.from(base64, 'base64');
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    let offset = 8;
    for (const type of ['IHDR', 'IDAT', 'IEND']) {
        const size = png.readUInt32BE(offset);
        const end = offset + 8 + size;
        assert.equal(png.toString('ascii', offset + 4, offset + 8), type);
        assert.equal(png.readUInt32BE(end), crc32(png.subarray(offset + 4, end)), type + ' CRC');
        const data = png.subarray(offset + 8, end);
        if (type === 'IHDR') assert.equal(data.toString('hex'), '00000010000000100802000000');
        if (type === 'IDAT') {
            const pixels = inflateSync(data, { maxOutputLength: 16 * 49 });
            assert.equal(pixels.toString('hex'), ('00' + 'ff0000'.repeat(16)).repeat(16));
        }
        if (type === 'IEND') assert.equal(size, 0);
        offset = end + 4;
    }
    assert.equal(offset, png.length);
}
