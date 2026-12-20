import { Injectable, Logger } from '@nestjs/common';

/** Sends one SMS. Implement this for your gateway and bind it in AuthModule. */
export abstract class SmsProvider {
  abstract send(to: string, message: string): Promise<void>;
}

/** Development driver: prints the message in the server log instead of sending it. */
@Injectable()
export class ConsoleSmsProvider extends SmsProvider {
  private readonly logger = new Logger('SMS');
  async send(to: string, message: string): Promise<void> {
    this.logger.log(`→ ${to}: ${message}`);
  }
}

/**
 * Generic HTTP gateway driver, configured from the environment:
 *   SMS_HTTP_URL     e.g. https://gateway.example/send?key=KEY&to={to}&text={message}
 *   SMS_HTTP_METHOD  GET (default) or POST
 *   SMS_HTTP_BODY    POST body template, e.g. to={to}&text={message}
 *   SMS_HTTP_CONTENT_TYPE  default application/x-www-form-urlencoded
 * Placeholders: {to} = 8801XXXXXXXXX, {to_plus} = +8801XXXXXXXXX, {to_local} = 01XXXXXXXXX, {message}.
 * Any 2xx response counts as sent; adjust here if your gateway reports errors inside a 200 body.
 */
@Injectable()
export class HttpSmsProvider extends SmsProvider {
  async send(to: string, message: string): Promise<void> {
    const url = process.env.SMS_HTTP_URL;
    if (!url) throw new Error('SMS_HTTP_URL is not set');
    const fill = (tpl: string) =>
      tpl
        .replaceAll('{to_plus}', encodeURIComponent(to))
        .replaceAll('{to_local}', encodeURIComponent('0' + to.slice(4)))
        .replaceAll('{to}', encodeURIComponent(to.replace('+', '')))
        .replaceAll('{message}', encodeURIComponent(message));
    const method = (process.env.SMS_HTTP_METHOD ?? 'GET').toUpperCase();
    const res = await fetch(fill(url), {
      method,
      headers: method === 'POST' ? { 'Content-Type': process.env.SMS_HTTP_CONTENT_TYPE ?? 'application/x-www-form-urlencoded' } : undefined,
      body: method === 'POST' && process.env.SMS_HTTP_BODY ? fill(process.env.SMS_HTTP_BODY) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`SMS gateway answered ${res.status}`);
  }
}
