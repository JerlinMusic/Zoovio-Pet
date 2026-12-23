import test from 'node:test';
import assert from 'node:assert/strict';
import {
  audioExtensionFromMime,
  blobToAudioDataUrl,
  buildVoiceNoteFileName,
  formatAudioDuration,
  isAudioAttachment,
  isSafeAudioDataUrl,
  mapMicrophoneError,
  normalizeAudioMimeType,
  resolveAttachmentType,
  transcribeVoiceNoteAudio,
} from './voiceNote';

test('formatAudioDuration formats seconds into m:ss cleanly and clamps invalid inputs', () => {
  assert.equal(formatAudioDuration(0), '0:00');
  assert.equal(formatAudioDuration(7), '0:07');
  assert.equal(formatAudioDuration(65), '1:05');
  assert.equal(formatAudioDuration(90), '1:30');
  assert.equal(formatAudioDuration(-12), '0:00');
  assert.equal(formatAudioDuration(Number.NaN), '0:00');
});

test('audioExtensionFromMime and normalizeAudioMimeType handle common codec headers', () => {
  assert.equal(normalizeAudioMimeType(' AUDIO/WebM;codecs=opus '), 'audio/webm;codecs=opus');
  assert.equal(normalizeAudioMimeType('application/octet-stream'), 'audio/webm');
  assert.equal(normalizeAudioMimeType(undefined), 'audio/webm');

  assert.equal(audioExtensionFromMime('audio/webm;codecs=opus'), 'webm');
  assert.equal(audioExtensionFromMime('audio/ogg;codecs=opus'), 'ogg');
  assert.equal(audioExtensionFromMime('audio/mp4'), 'm4a');
  assert.equal(audioExtensionFromMime('audio/mpeg'), 'mp3');
  assert.equal(audioExtensionFromMime('audio/wav'), 'wav');

  assert.equal(buildVoiceNoteFileName('audio/ogg;codecs=opus', 1730000000000), 'nota-voz-1730000000000.ogg');
});

test('isSafeAudioDataUrl accepts valid base64 audio data URLs and blocks unsafe schemes', () => {
  assert.equal(isSafeAudioDataUrl('data:audio/webm;codecs=opus;base64,GkXfo59ChoEBQveBAULygQ=='), true);
  assert.equal(isSafeAudioDataUrl('data:audio/mp4;base64,AAAAIGZ0eXBtcDQy'), true);

  assert.equal(isSafeAudioDataUrl(''), false);
  assert.equal(isSafeAudioDataUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAudioDataUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isSafeAudioDataUrl('data:audio/webm;base64,not valid chars!'), false);
  assert.equal(isSafeAudioDataUrl('https://example.com/audio.webm'), false);
});

test('isAudioAttachment and resolveAttachmentType detect voice notes across explicit and legacy payloads', () => {
  assert.equal(
    isAudioAttachment({
      attachmentType: 'nota_voz',
      mimeType: 'audio/webm',
      fileDataUrl: 'data:audio/webm;base64,AAAA',
    }),
    true
  );
  assert.equal(
    isAudioAttachment({
      mimeType: 'audio/ogg;codecs=opus',
      fileDataUrl: 'data:audio/ogg;codecs=opus;base64,AAAA',
    }),
    true
  );
  assert.equal(
    isAudioAttachment({
      attachmentType: 'archivo',
      mimeType: 'application/pdf',
      fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQ=',
    }),
    false
  );

  assert.equal(resolveAttachmentType({ attachmentType: 'nota_voz', mimeType: 'application/octet-stream' }), 'nota_voz');
  assert.equal(resolveAttachmentType({ mimeType: 'audio/mp4' }), 'nota_voz');
  assert.equal(resolveAttachmentType({ mimeType: 'image/png', fileDataUrl: 'data:image/png;base64,AAAA' }), 'archivo');
  assert.equal(resolveAttachmentType(null), 'archivo');
});

test('mapMicrophoneError translates DOMException error names into clear Spanish messages', () => {
  assert.match(mapMicrophoneError({ name: 'NotAllowedError' }), /Permiso de micrófono denegado/);
  assert.match(mapMicrophoneError({ name: 'NotFoundError' }), /No se detectó ningún micrófono/);
  assert.match(mapMicrophoneError({ name: 'NotReadableError' }), /siendo utilizado por otra aplicación/);
  assert.match(mapMicrophoneError({ name: 'SecurityError' }), /HTTPS/);
  assert.equal(mapMicrophoneError(new Error('Fallo específico')), 'Fallo específico');
});

test('blobToAudioDataUrl rejects empty blobs and encodes valid audio blobs', async () => {
  await assert.rejects(() => blobToAudioDataUrl(new Blob([], { type: 'audio/webm' })), /vacía/);

  // Mock minimal FileReader in Node for blobToAudioDataUrl verification
  const prevFileReader = (globalThis as { FileReader?: unknown }).FileReader;
  class MockFileReader {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(blob: Blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          const mime = blob.type || 'application/octet-stream';
          this.result = `data:${mime};base64,${b64}`;
          this.onload?.();
        })
        .catch(() => {
          this.onerror?.();
        });
    }
  }
  (globalThis as { FileReader: unknown }).FileReader = MockFileReader;

  try {
    const validBlob = new Blob([Uint8Array.from([1, 2, 3, 4])], { type: 'audio/webm;codecs=opus' });
    const dataUrl = await blobToAudioDataUrl(validBlob, 1024);
    assert.equal(dataUrl, 'data:audio/webm;codecs=opus;base64,AQIDBA==');

    const genericBlob = new Blob([Uint8Array.from([5, 6, 7])], { type: 'application/octet-stream' });
    const normalizedUrl = await blobToAudioDataUrl(genericBlob, 1024);
    assert.equal(normalizedUrl, 'data:audio/webm;base64,BQYH');

    await assert.rejects(() => blobToAudioDataUrl(validBlob, 20), /tamaño máximo/);
  } finally {
    if (prevFileReader === undefined) {
      delete (globalThis as { FileReader?: unknown }).FileReader;
    } else {
      (globalThis as { FileReader: unknown }).FileReader = prevFileReader;
    }
  }
});

test('transcribeVoiceNoteAudio validates audio URL, calls server route, and returns clean transcript', async () => {
  await assert.rejects(
    () => transcribeVoiceNoteAudio({ fileDataUrl: 'data:text/plain;base64,SGVsbG8=' }),
    /formato de audio válido/
  );

  let capturedUrl = '';
  let capturedAuth = '';
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    const headers = (init?.headers || {}) as Record<string, string>;
    capturedAuth = headers.Authorization || '';
    return new Response(
      JSON.stringify({ transcription: 'La perrita comió bien esta mañana.', model: 'gemini-3.5-transcribe' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const transcript = await transcribeVoiceNoteAudio({
    fileDataUrl: 'data:audio/webm;codecs=opus;base64,GkXfo59C',
    idToken: 'tok_abc',
    language: 'es',
    fetchImpl: mockFetch,
  });
  assert.equal(capturedUrl, '/api/chat/transcribe-voice');
  assert.equal(capturedAuth, 'Bearer tok_abc');
  assert.equal(transcript, 'La perrita comió bien esta mañana.');
});
