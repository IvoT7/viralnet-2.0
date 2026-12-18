import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  // Reads apps/server/.env (DATABASE_URL, PORT) with Node's built-in loader, if the file exists.
  try {
    process.loadEnvFile();
  } catch {
    // No .env file: use the real environment (CI, hosting).
  }
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  app.enableCors({ origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/] });
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`ViralNet API running on http://localhost:${port}/api`, 'Bootstrap');
}
await bootstrap();
