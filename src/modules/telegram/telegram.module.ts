import { Global, Module } from '@nestjs/common';
import { TelegramService } from 'src/modules/telegram/telegram.service';

@Global()
@Module({
  imports: [],
  controllers: [],
  providers: [TelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}
