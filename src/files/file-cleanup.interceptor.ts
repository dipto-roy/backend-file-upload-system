import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable, catchError, from, throwError } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { unlink } from 'fs/promises';

/**
 * Interceptor that cleans up uploaded temp files when request fails.
 * This handles cases where ParseFilePipe validation fails after
 * Multer has already written the file to disk.
 */
@Injectable()
export class FileCleanupInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();

    return next.handle().pipe(
      catchError((error: Error) => {
        const file = request.file as Express.Multer.File | undefined;
        if (file?.path) {
          return from(unlink(file.path).catch(() => {})).pipe(
            switchMap(() => throwError(() => error)),
          );
        }
        return throwError(() => error);
      }),
    );
  }
}
