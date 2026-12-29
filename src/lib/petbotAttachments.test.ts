import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PETBOT_MAX_INLINE_ATTACHMENT_BYTES,
  validatePetBotInlineAttachments,
} from './petbotAttachments.ts';

const ONE_PIXEL_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aG2sAAAAASUVORK5CYII=';

test('PetBot validates image attachments by MIME and magic bytes', () => {
  const [file] = validatePetBotInlineAttachments([{
    fileName: 'foto.png',
    mimeType: 'image/png',
    dataUrl: `data:image/png;base64,${ONE_PIXEL_PNG}`,
  }]);
  assert.equal(file.mimeType, 'image/png');
  assert.equal(file.fileName, 'foto.png');
  assert.ok(file.sizeBytes > 0);
});

test('PetBot rejects MIME spoofing and unsupported file extensions/types', () => {
  assert.throws(
    () => validatePetBotInlineAttachments([{
      fileName: 'foto.jpg',
      mimeType: 'image/jpeg',
      dataUrl: `data:image/jpeg;base64,${ONE_PIXEL_PNG}`,
    }]),
    /firma binaria|MIME|corresponde/i
  );
  assert.throws(
    () => validatePetBotInlineAttachments([{
      fileName: 'ejecutable.svg',
      mimeType: 'image/svg+xml',
      dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    }]),
    /admite imágenes|no válido/i
  );
});

test('PetBot rejects traversal names, oversized files and more than two attachments', () => {
  assert.throws(
    () => validatePetBotInlineAttachments([{
      fileName: '../foto.png',
      mimeType: 'image/png',
      dataUrl: `data:image/png;base64,${ONE_PIXEL_PNG}`,
    }]),
    /nombre|caracteres/i
  );

  const oversized = Buffer.concat([
    Buffer.from(ONE_PIXEL_PNG, 'base64'),
    Buffer.alloc(PETBOT_MAX_INLINE_ATTACHMENT_BYTES),
  ]).toString('base64');
  assert.throws(
    () => validatePetBotInlineAttachments([{
      fileName: 'pesado.png',
      mimeType: 'image/png',
      dataUrl: `data:image/png;base64,${oversized}`,
    }]),
    /520 KB|peso|grande/i
  );

  const attachment = {
    fileName: 'foto.png',
    mimeType: 'image/png',
    dataUrl: `data:image/png;base64,${ONE_PIXEL_PNG}`,
  };
  assert.throws(
    () => validatePetBotInlineAttachments([attachment, attachment, attachment]),
    /máximo 2 archivos/i
  );
});
