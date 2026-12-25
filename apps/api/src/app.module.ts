import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AiController, AiService, AnthropicProvider, LLM } from './ai';
import { AuditController, AuthController, TeamController } from './auth';
import { ClientsController } from './clients';
import { AllExceptionsFilter, AuditService, AuthGuard, PrismaService } from './common';
import { MediaController, MediaService, PublicMediaController } from './media';
import { PublishController, PublishService } from './publish';
import { DashboardController, HostingController, InboxController, PublicFormsController } from './public';
import { PreviewController, SitesController, SitesService } from './sites';

@Module({
  imports: [JwtModule.register({ global: true, secret: process.env.JWT_SECRET ?? 'dev-insecure' }), ThrottlerModule.forRoot([{ ttl: 60000, limit: process.env.NODE_ENV === 'test' ? 100000 : 300 }])],
  controllers: [AuthController, TeamController, AuditController, ClientsController, SitesController, PreviewController, MediaController, PublicMediaController, PublishController, HostingController, PublicFormsController, InboxController, DashboardController, AiController],
  providers: [PrismaService, AuditService, SitesService, MediaService, PublishService, AiService, { provide: LLM, useClass: AnthropicProvider },
    { provide: APP_GUARD, useClass: ThrottlerGuard }, { provide: APP_GUARD, useClass: AuthGuard }, { provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
export class AppModule {}
