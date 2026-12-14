import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors({ origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/] });
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  Logger.log(`ViralNet API running on http://localhost:${port}/api`, 'Bootstrap');
}
await bootstrap();
