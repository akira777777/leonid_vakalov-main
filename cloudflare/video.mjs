function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header?.trim());
  if (!match || (!match[1] && !match[2])) return;
  const [, first, last] = match;
  if (!first && Number(last) === 0) return null;
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

function matchesIfRange(value, headers) {
  if (!value) return true;
  if (value.startsWith('"')) return value === headers.get('ETag');
  const modified = Date.parse(headers.get('Last-Modified'));
  return Number.isFinite(modified) && Date.parse(value) === modified;
}

// Read only as far as the requested range and cancel when the last byte is sent.
function sliceBody(body, start, length) {
  const reader = body.getReader();
  let skip = start;
  let remaining = length;
  return new ReadableStream({
    async pull(controller) {
      try {
        while (remaining > 0) {
          const { value, done } = await reader.read();
          if (done) throw new Error('Video asset ended before requested range');
          if (skip >= value.byteLength) {
            skip -= value.byteLength;
            continue;
          }
          const chunk = value.subarray(skip, skip + remaining);
          skip = 0;
          remaining -= chunk.byteLength;
          controller.enqueue(chunk);
          if (remaining === 0) {
            controller.close();
            await reader.cancel();
            reader.releaseLock();
          }
          return;
        }
      } catch (error) {
        if (remaining > 0) controller.error(error);
        reader.releaseLock();
      }
    },
    async cancel(reason) {
      try { await reader.cancel(reason); } finally { reader.releaseLock(); }
    },
  });
}

export async function videoResponse(request, assets, context, size) {
  // Static Assets can ignore Range. Request the original representation and slice its stream.
  const assetRequest = new Request(request);
  assetRequest.headers.delete('Range');
  assetRequest.headers.delete('If-Range');
  assetRequest.headers.set('Accept-Encoding', 'identity');
  const asset = await assets.fetch(assetRequest);
  if (asset.status !== 200 || (asset.headers.get('Content-Encoding') ?? 'identity') !== 'identity') return asset;
  const headers = new Headers(asset.headers);
  headers.set('Content-Length', String(size));
  headers.set('Accept-Ranges', 'bytes');
  const range = request.method === 'GET' && matchesIfRange(request.headers.get('If-Range'), headers)
    ? byteRange(request.headers.get('Range'), size)
    : undefined;
  if (range === undefined || !asset.body) return new Response(asset.body, { status: 200, headers });
  if (!range) {
    context.waitUntil(asset.body.cancel());
    headers.set('Content-Range', `bytes */${size}`);
    headers.delete('Content-Length');
    return new Response(null, { status: 416, headers });
  }
  const { start, end } = range;
  const length = end - start + 1;
  const { readable, writable } = new FixedLengthStream(length);
  // The runtime uses the length of this stream for the Content-Length header.
  context.waitUntil(sliceBody(asset.body, start, length).pipeTo(writable).catch(() => {
    if (!request.signal.aborted) console.warn('Video response ended before the range was sent');
  }));
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(length));
  return new Response(readable, { status: 206, headers });
}
