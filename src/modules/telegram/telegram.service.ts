/* eslint-disable */
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Telegraf, Context } from 'telegraf';
import config from 'src/config';
import { EnabledOnly } from '../../common/decorators/enabled-only';
import * as dayjs from 'dayjs';

@Injectable()
export class TelegramService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TelegramService.name);
  private isEnabled = false;
  private readonly bot: Telegraf<Context>;
  private readonly notifChatId: string | null;
  private readonly systemChatId: string | null;
  private readonly tempChatId: string | null;

  constructor() {
    if (config.telegram.botToken && config.telegram.botToken !== '') {
      this.bot = new Telegraf<Context>(config.telegram.botToken);
      this.notifChatId =
        config.telegram.notificationChatId &&
        config.telegram.notificationChatId !== ''
          ? config.telegram.notificationChatId
          : null;

      this.systemChatId =
        config.telegram.systemChatId && config.telegram.systemChatId !== ''
          ? config.telegram.systemChatId
          : null;

      this.tempChatId =
        config.telegram.tempChatId && config.telegram.tempChatId !== ''
          ? config.telegram.tempChatId
          : null;

      this.isEnabled = true;
    }
  }

  onApplicationBootstrap() {
    this.sendSystemMessage(
      `\u{1F50C} TradeApp was started:\n\n` +
        `Environment: ${config.env}\n` +
        `Time: ${dayjs().format('MMMM D, YYYY h:mm A Z')}`,
    );
  }

  @EnabledOnly()
  async sendMessage(message: string): Promise<void> {
    if (!this.notifChatId) return;
    try {
      await this.bot.telegram.sendMessage(this.notifChatId, message, {
        parse_mode: 'HTML',
      });
    } catch (e) {
      this.logger.error(e);
    }
  }

  @EnabledOnly()
  async sendSystemMessage(message: string): Promise<void> {
    if (!this.systemChatId) return;
    try {
      await this.bot.telegram.sendMessage(this.systemChatId, message, {
        parse_mode: 'HTML',
      });
    } catch (e) {
      this.logger.error(e);
    }
  }

  @EnabledOnly()
  async sendTempMessage(message: string): Promise<void> {
    if (!this.systemChatId) return;
    try {
      await this.bot.telegram.sendMessage(this.tempChatId, message, {
        parse_mode: 'HTML',
      });
    } catch (e) {
      this.logger.error(e);
    }
  }
}
