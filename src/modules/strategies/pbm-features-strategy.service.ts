import { Injectable, Logger } from '@nestjs/common';
import { BinanceFeaturesService } from 'src/modules/binance/binance-features.service';
import { EnabledOnly } from '../../common/decorators/enabled-only';
import config from 'src/config';

@Injectable()
export class PbmFeaturesStrategyService {
  private readonly logger = new Logger(PbmFeaturesStrategyService.name);
  isEnabled = true;
  symbol = 'ETHUSDT';
  leverage = 10;

  constructor(private binanceService: BinanceFeaturesService) {}

  @EnabledOnly()
  async strategyTasksChecker() {
    // const symbolConfig = await this.binanceService.getFuturesSymbolConfig(
    //   this.symbol,
    // );
    // this.logger.log('symbolConfig', symbolConfig);

    // const balance = await this.binanceService.getBalanceV3();
    // this.logger.log('balance', balance);

    const positions = await this.binanceService.getPositionsV3(this.symbol);
    this.logger.log('positions', positions);

    // await this.binanceService.setLeverage(this.symbol, 10);
    //
    // await this.binanceService.setPositionMode('true');

    // await this.binanceService.submitNewOrder({
    //
    // });
  }
}
