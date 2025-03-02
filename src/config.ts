import { config } from 'dotenv';
import * as process from 'process';

config({ path: process.env.DOTENV_CONFIG_PATH || '.env' });

console.log('Started env', process.env.NODE_ENV);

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
};
