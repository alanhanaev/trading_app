import { config } from 'dotenv';
import * as process from 'process';
import { KlineInterval } from 'binance/lib/types/shared';

config({ path: process.env.DOTENV_CONFIG_PATH || '.env' });

interface PbmSpot {
  isEnabled: boolean;
  paramVWMA: number;
  paramPMARP: number;
  paramSMA: number;
  paramBWWP: number;
  exitDurationMinutes: number;
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  assetValueType: 'fixed' | 'percent';
  side: 'BUY' | 'SELL';
  quoteAssetValue?: string; // Just string, if assetValueType='percent', value will be from '0' to '100'
  baseAssetValue?: string; // Just string, if assetValueType='percent', value will be from '0' to '100'
  quoteAssetMinValue?: string;
  baseAssetMinValue?: string;
}

interface MacdFeatures {
  isEnabled: boolean;
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  marginAsset: string;
  assetValueType: 'fixed' | 'percent';
  marginAssetValue: string; // Just string, if assetValueType='percent', value will be from '0' to '100'
  leverage: number;
  timeoutBetweenTradingMin: number;
}

interface CoinMPbm {
  isEnabled: boolean;
  paramVWMA: number;
  paramPMARP: number;
  paramSMA: number;
  paramBWWP: number;
  exitDurationMinutes: number;
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  leverage: number;
  positionSide: 'LONG' | 'SHORT';
  contractSize: number;
  assetValueType: 'percent'; // only percent supported
  marginAssetValue: string;
}

interface UsdMCrossBB {
  isEnabled: boolean;
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  assetValueType: 'percent'; // only percent supported
  marginAssetValue: string;
  klinesInterval: KlineInterval;
  klinesLimit: number;
  maxPrecision: number;
  leverage: number;
  takeProfit: number;
  stopLoss: number;
  maxDelayForNewKlineSec: number;
  orderExpirationSec: number;
  minNotional: number;
  minQty: number;
}

const pbmSpot: PbmSpot | null =
  process.env.STRATEGY_PBM_SPOT && process.env.STRATEGY_PBM_SPOT !== ''
    ? (JSON.parse(process.env.STRATEGY_PBM_SPOT) as PbmSpot)
    : null;

const macdFeatures: MacdFeatures | null =
  process.env.STRATEGY_MACD_FEATURES &&
  process.env.STRATEGY_MACD_FEATURES !== ''
    ? (JSON.parse(process.env.STRATEGY_MACD_FEATURES) as MacdFeatures)
    : null;

const coinMPbm: CoinMPbm | null =
  process.env.STRATEGY_COINM_PBM && process.env.STRATEGY_COINM_PBM !== ''
    ? (JSON.parse(process.env.STRATEGY_COINM_PBM) as CoinMPbm)
    : null;

const usdMCrossBB: UsdMCrossBB | null =
  process.env.STRATEGY_USDM_CROSSBB && process.env.STRATEGY_USDM_CROSSBB !== ''
    ? (JSON.parse(process.env.STRATEGY_USDM_CROSSBB) as UsdMCrossBB)
    : null;

interface Config {
  env: string;
  http: {
    port: number;
  };
  mongo: {
    uri: string;
  };
  binance: {
    apiKey: string;
    apiSecret: string;
    apiKey2: string;
    apiSecret2: string;
  };
  telegram: {
    botToken: string;
    botUsername: string;
    notificationChatId: string;
    systemChatId: string;
    tempChatId: string;
  };
  strategies: {
    pbmSpot: PbmSpot;
    macdFeatures: MacdFeatures;
    coinMPbm: CoinMPbm;
    usdMCrossBB: UsdMCrossBB;
  };
}

export default {
  env: process.env.NODE_ENV || 'prod',
  http: {
    port: process.env.PORT ? parseInt(process.env.PORT) : 3000,
  },
  mongo: {
    uri: process.env.MONGO,
  },
  binance: {
    apiKey: process.env.BINANCE_API_KEY,
    apiSecret: process.env.BINANCE_API_SECRET,
    apiKey2: process.env.BINANCE_API_KEY_2,
    apiSecret2: process.env.BINANCE_API_SECRET_2,
  },
  telegram: {
    botToken: process.env.TG_BOT_TOKEN,
    botUsername: process.env.TG_BOT_USERNAME,
    notificationChatId: process.env.TG_NOTIFICATION_CHAT_ID,
    systemChatId: process.env.TG_SYSTEM_CHAT_ID,
    tempChatId: process.env.TG_TEMP_CHAT_ID,
  },
  strategies: {
    pbmSpot: {
      isEnabled: pbmSpot !== null,
      paramVWMA: pbmSpot?.paramVWMA,
      paramPMARP: pbmSpot?.paramPMARP,
      paramSMA: pbmSpot?.paramSMA,
      paramBWWP: pbmSpot?.paramBWWP,
      exitDurationMinutes: pbmSpot?.exitDurationMinutes,
      symbol: pbmSpot?.symbol,
      baseAsset: pbmSpot?.baseAsset,
      quoteAsset: pbmSpot?.quoteAsset,
      assetValueType: pbmSpot?.assetValueType,
      side: pbmSpot?.side,
      ...(pbmSpot?.quoteAssetValue
        ? {
            quoteAssetValue: pbmSpot?.quoteAssetValue,
            quoteAssetMinValue: pbmSpot?.quoteAssetMinValue,
          }
        : {}),
      ...(pbmSpot?.baseAssetValue
        ? {
            baseAssetValue: pbmSpot?.baseAssetValue,
            baseAssetMinValue: pbmSpot?.baseAssetMinValue,
          }
        : {}),
    },
    macdFeatures: {
      isEnabled: macdFeatures !== null,
      symbol: macdFeatures?.symbol,
      baseAsset: macdFeatures?.baseAsset,
      quoteAsset: macdFeatures?.quoteAsset,
      marginAsset: macdFeatures?.marginAsset,
      assetValueType: macdFeatures?.assetValueType,
      marginAssetValue: macdFeatures?.marginAssetValue,
      leverage: macdFeatures?.leverage,
      timeoutBetweenTradingMin: macdFeatures?.timeoutBetweenTradingMin,
    },
    coinMPbm: {
      isEnabled: coinMPbm !== null,
      paramVWMA: coinMPbm?.paramVWMA,
      paramPMARP: coinMPbm?.paramPMARP,
      paramSMA: coinMPbm?.paramSMA,
      paramBWWP: coinMPbm?.paramBWWP,
      exitDurationMinutes: coinMPbm?.exitDurationMinutes,
      symbol: coinMPbm?.symbol,
      baseAsset: coinMPbm?.baseAsset,
      quoteAsset: coinMPbm?.quoteAsset,
      leverage: coinMPbm?.leverage,
      contractSize: coinMPbm?.contractSize,
      positionSide: coinMPbm?.positionSide,
      assetValueType: coinMPbm?.assetValueType,
      marginAssetValue: coinMPbm?.marginAssetValue,
    },
    usdMCrossBB: {
      isEnabled: usdMCrossBB !== null,
      symbol: usdMCrossBB?.symbol,
      baseAsset: usdMCrossBB?.baseAsset,
      quoteAsset: usdMCrossBB?.quoteAsset,
      assetValueType: usdMCrossBB?.assetValueType,
      marginAssetValue: usdMCrossBB?.marginAssetValue,
      klinesInterval: usdMCrossBB?.klinesInterval,
      klinesLimit: usdMCrossBB?.klinesLimit,
      maxPrecision: usdMCrossBB?.maxPrecision,
      leverage: usdMCrossBB?.leverage,
      takeProfit: usdMCrossBB?.takeProfit,
      stopLoss: usdMCrossBB?.stopLoss,
      maxDelayForNewKlineSec: usdMCrossBB?.maxDelayForNewKlineSec,
      orderExpirationSec: usdMCrossBB?.orderExpirationSec,
      minNotional: usdMCrossBB?.minNotional,
      minQty: usdMCrossBB?.minQty,
    },
  },
} as Config;
