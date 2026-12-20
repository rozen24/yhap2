import { Injectable, Logger } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { apiError } from '../common/errors';
import { getEnv } from '../config/env';

const CANDIDATES: Record<string, string[]> = {
  win32: [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ],
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
  linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
};

/** Renders certificate HTML to PDF with a locally installed Chrome or Edge (puppeteer-core, nothing is downloaded). */
@Injectable()
export class PdfService {
  private readonly logger = new Logger(PdfService.name);
  private running = 0;
  private waiting: Array<() => void> = [];
  private static readonly MAX_PARALLEL = 2;

  chromePath(): string | undefined {
    const configured = getEnv().chromePath;
    if (configured) return existsSync(configured) ? configured : undefined;
    return (CANDIDATES[process.platform] ?? []).find((p) => existsSync(p));
  }

  private async slot<T>(fn: () => Promise<T>): Promise<T> {
    if (this.running >= PdfService.MAX_PARALLEL) await new Promise<void>((r) => this.waiting.push(r));
    this.running++;
    try {
      return await fn();
    } finally {
      this.running--;
      this.waiting.shift()?.();
    }
  }

  async htmlToPdf(html: string): Promise<Buffer> {
    const executablePath = this.chromePath();
    if (!executablePath) {
      throw apiError(501, 'PDF_UNAVAILABLE', 'PDF download needs Google Chrome or Microsoft Edge on the server. Set CHROME_PATH in .env, or use the print view.');
    }
    return this.slot(async () => {
      const puppeteer = await import('puppeteer-core');
      const root = typeof process.getuid === 'function' && process.getuid() === 0;
      const browser = await puppeteer.launch({
        executablePath,
        headless: true,
        args: root || process.env.PDF_NO_SANDBOX === 'true' ? ['--no-sandbox', '--disable-setuid-sandbox'] : [],
      });
      try {
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: 'load', timeout: 30_000 });
        await page.evaluate('document.fonts.ready');
        const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
        return Buffer.from(pdf);
      } catch (e) {
        this.logger.error(`PDF render failed: ${(e as Error).message}`);
        throw apiError(500, 'PDF_FAILED', 'The PDF could not be created');
      } finally {
        await browser.close().catch(() => undefined);
      }
    });
  }
}
