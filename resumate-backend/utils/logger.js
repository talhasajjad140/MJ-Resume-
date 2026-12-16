const crypto = require('crypto');

// Log levels with numeric values for filtering
const LOG_LEVELS = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 };

const CURRENT_LEVEL = LOG_LEVELS[
  (process.env.LOG_LEVEL || 'INFO').toUpperCase()
] ?? LOG_LEVELS.INFO;

/**
 * Write a structured JSON log line to stdout/stderr.
 * Uses process.stdout.write to bypass any console.log overrides.
 */
function writeLog(level, service, message, meta = {}) {
  if (LOG_LEVELS[level] < CURRENT_LEVEL) return;

  const entry = {
    timestamp: new Date().toISOString(),
    level: level.toLowerCase(),
    service,
    message,
  };

  // Merge meta fields directly into the log entry
  for (const [key, value] of Object.entries(meta)) {
    if (value !== undefined && value !== null) {
      entry[key] = value;
    }
  }

  const line = JSON.stringify(entry) + '\n';
  const stream = level === 'ERROR' ? process.stderr : process.stdout;
  stream.write(line);
}

/**
 * Create a logger instance for a specific service/module.
 *
 * Usage:
 *   const logger = createLogger('PDFGenerator');
 *   logger.info('Generation started', { templateId: 'modern' });
 *
 *   // With request context:
 *   const log = logger.child({ requestId: req.requestId, userId: req.user?.id });
 *   log.info('Processing request');
 */
function createLogger(service) {
  const logger = {
    debug: (msg, meta) => writeLog('DEBUG', service, msg, meta),
    info: (msg, meta) => writeLog('INFO', service, msg, meta),
    warn: (msg, meta) => writeLog('WARN', service, msg, meta),
    error: (msg, meta) => writeLog('ERROR', service, msg, meta),

    /**
     * Create a child logger with default metadata baked in.
     * Every log call from the child automatically includes these fields.
     */
    child(defaultMeta) {
      return {
        debug: (msg, meta) => writeLog('DEBUG', service, msg, { ...defaultMeta, ...meta }),
        info: (msg, meta) => writeLog('INFO', service, msg, { ...defaultMeta, ...meta }),
        warn: (msg, meta) => writeLog('WARN', service, msg, { ...defaultMeta, ...meta }),
        error: (msg, meta) => writeLog('ERROR', service, msg, { ...defaultMeta, ...meta }),
        // Allow further nesting
        child(extraMeta) {
          return logger.child({ ...defaultMeta, ...extraMeta });
        },
        time(label, fn, meta) {
          return logger.time(label, fn, { ...defaultMeta, ...meta });
        },
      };
    },

    /**
     * Time an async operation. Logs duration on success or failure.
     *
     * Usage:
     *   const result = await log.time('AI generation', () => generateResume(data));
     */
    async time(label, fn, meta = {}) {
      const start = Date.now();
      try {
        const result = await fn();
        writeLog('INFO', service, `${label} completed`, {
          ...meta,
          durationMs: Date.now() - start,
        });
        return result;
      } catch (err) {
        writeLog('ERROR', service, `${label} failed`, {
          ...meta,
          durationMs: Date.now() - start,
          error: err.message,
          errorCode: err.code || err.statusCode,
        });
        throw err;
      }
    },
  };

  return logger;
}

function generateRequestId() {
  return crypto.randomBytes(8).toString('hex');
}

module.exports = { createLogger, generateRequestId, LOG_LEVELS };
