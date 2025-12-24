import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';

const { combine, timestamp, printf, errors, colorize, json } = winston.format;

// Format log cho console
const consoleFormat = combine(
  colorize(),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ level, message, timestamp, stack, ...meta }) => {
    return `[${timestamp}] ${level}: ${message} ${stack ? '\n' + stack : ''
      } ${Object.keys(meta).length ? JSON.stringify(meta) : ''}`;
  })
);

// Transport ghi file (rotate theo ngày)
const fileTransport = new DailyRotateFile({
  filename: 'logs/app-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  maxSize: '20m',
  maxFiles: '14d',
});

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: combine(timestamp(), errors({ stack: true }), json()),
  transports: [
    fileTransport,
    new winston.transports.Console({
      format: consoleFormat,
    }),
  ],
});
