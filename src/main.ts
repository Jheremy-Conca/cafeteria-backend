import 'reflect-metadata';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import * as Sentry from '@sentry/node';
import { AppModule } from './app.module';
import { ErroresFilter } from './common/errores.filter';

async function bootstrap() {
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV ?? 'production',
    });
  }
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.useGlobalFilters(new ErroresFilter(app.get(HttpAdapterHost).httpAdapter));
  app.enableCors({ origin: process.env.WEB_URL ?? false });
  await app.listen(process.env.PORT ?? 3001, '0.0.0.0');
}
bootstrap();
