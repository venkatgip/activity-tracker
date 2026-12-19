import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';

/** Every error leaves the API as { code, message, details? }. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: { code: string; message: string; details?: unknown } = {
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong',
    };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse() as unknown;
      if (typeof r === 'string') {
        body = { code: HttpStatus[status] ?? 'ERROR', message: r };
      } else if (r && typeof r === 'object') {
        const o = r as Record<string, unknown>;
        const msg = Array.isArray(o.message) ? o.message.join(', ') : o.message;
        body = {
          code: typeof o.code === 'string' ? o.code : (HttpStatus[status] ?? 'ERROR'),
          message: typeof msg === 'string' ? msg : exception.message,
          details: o.details,
        };
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        body = { code: 'ALREADY_EXISTS', message: 'A record with these values already exists' };
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        body = { code: 'NOT_FOUND', message: 'Record not found' };
      } else {
        this.logger.error(exception.message, exception.stack);
      }
    } else {
      this.logger.error((exception as Error)?.message ?? String(exception), (exception as Error)?.stack);
    }

    res.status(status).json(body);
  }
}
