// Count actual UTF-8 bytes before parsing, including requests without Content-Length.
export class RequestFailure extends Error {
  constructor(status) {
    super(`Invalid request (${status})`);
    this.status = status;
  }
}

export async function readJson(request, maxBytes) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestFailure(415);
  }
  if (Number(request.headers.get('content-length')) > maxBytes) throw new RequestFailure(413);
  if (!request.body) throw new RequestFailure(400);
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new RequestFailure(413);
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof RequestFailure) throw error;
    throw new RequestFailure(400);
  } finally {
    reader.releaseLock();
  }
}
