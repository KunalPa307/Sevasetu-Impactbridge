const { EventEmitter } = require('events');

const bus = new EventEmitter();
bus.setMaxListeners(100);

function emitLiveEvent(type, payload = {}) {
  bus.emit('live', {
    type,
    payload,
    timestamp: new Date().toISOString()
  });
}

function attachSseClient(req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);

  const onEvent = (evt) => {
    try {
      res.write(`data: ${JSON.stringify(evt)}\n\n`);
    } catch {}
  };

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {}
  }, 25000);

  bus.on('live', onEvent);
  req.on('close', () => {
    clearInterval(keepAlive);
    bus.off('live', onEvent);
  });
}

module.exports = {
  emitLiveEvent,
  attachSseClient
};
