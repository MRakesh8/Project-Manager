import pino from 'pino';

export function createLogger(level: string = 'info') {
  return pino({
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        '*.password',
        '*.secret',
        '*.secretValue',
        '*.token',
        '*.encryptedSecretPayload',
        '*.privateKey',
      ],
      censor: '[REDACTED]',
    },
  });
}
