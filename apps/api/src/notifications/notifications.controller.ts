import { Body, Controller, Delete, Get, Headers, Post } from '@nestjs/common';
import { markReadSchema, pushSubscriptionSchema, type UserDto } from '@tracker/shared';
import { z } from 'zod';
import { CurrentUser } from '../common/decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { NotificationsService } from './notifications.service.js';

@Controller()
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get('notifications')
  list(@CurrentUser() user: UserDto) {
    return this.service.list(user.id);
  }

  @Post('notifications/read')
  read(@CurrentUser() user: UserDto, @Body(new ZodPipe(markReadSchema)) body: z.infer<typeof markReadSchema>) {
    return this.service.markRead(user.id, body);
  }

  /** The browser needs this public key to create a push subscription. */
  @Get('push/key')
  key() {
    return { publicKey: this.service.publicKey };
  }

  @Post('push/subscribe')
  subscribe(
    @CurrentUser() user: UserDto,
    @Body(new ZodPipe(pushSubscriptionSchema)) body: z.infer<typeof pushSubscriptionSchema>,
    @Headers('user-agent') ua?: string,
  ) {
    return this.service.subscribe(user.id, body, ua);
  }

  @Delete('push/subscribe')
  unsubscribe(@CurrentUser() user: UserDto, @Body(new ZodPipe(z.object({ endpoint: z.string().min(1) }))) body: { endpoint: string }) {
    return this.service.unsubscribe(user.id, body.endpoint);
  }
}
