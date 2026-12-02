import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format } from 'node:util';

const logFile = fileURLToPath(new URL('../index.log', import.meta.url));

function writeLog(level: string, values: unknown[]): void {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] [${level}] ${format(...values)}\n`;
  try {
    appendFileSync(logFile, line, 'utf8');
  } catch (error) {
    process.stderr.write(`[Neva] Failed to write index.log: ${format(error)}\n`);
  }
}

console.log = (...values: unknown[]) => writeLog('INFO', values);
console.info = (...values: unknown[]) => writeLog('INFO', values);
console.warn = (...values: unknown[]) => writeLog('WARN', values);
console.error = (...values: unknown[]) => writeLog('ERROR', values);
console.debug = (...values: unknown[]) => writeLog('DEBUG', values);
