import { config } from 'dotenv';
import * as process from 'process';

config({ path: process.env.DOTENV_CONFIG_PATH || '.env' });

interface PbmSpot {
  isEnabled: boolean;
  paramVWMA: number;
  paramPMARP: number;
  paramSMA: number;
  paramBWWP: number;
  exitDurationMinutes: string;
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  assetValueType: 'fixed' | 'percent';
  side: 'BUY' | 'SELL';
  quoteAssetValue?: string;
  baseAssetValue?: string;
}

const pbmSpot: PbmSpot | null =
  process.env.STRATEGY_PBM_SPOT && process.env.STRATEGY_PBM_SPOT !== ''
    ? (JSON.parse(process.env.STRATEGY_PBM_SPOT) as PbmSpot)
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
  };
  strategies: {
    pbmSpot: PbmSpot;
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
        ? { quoteAssetValue: pbmSpot?.quoteAssetValue }
        : {}),
      ...(pbmSpot?.baseAssetValue
        ? { baseAssetValue: pbmSpot?.baseAssetValue }
        : {}),
    },
  },
} as Config;
