const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const isVercel = Boolean(process.env.VERCEL);
const defaultSqlitePath = isVercel
  ? '/tmp/sevasetu.db'
  : path.resolve(__dirname, '../../data/sevasetu.db');
const defaultUploadDir = isVercel
  ? '/tmp/sevasetu-uploads'
  : path.resolve(__dirname, '../../uploads');

module.exports = {
  PORT: Number(process.env.PORT || 5050),
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET || 'sevasetu-impactbridge-dev-secret-change-in-production-2026',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  DB_DRIVER: process.env.DB_DRIVER || 'sqlite',
  SQLITE_PATH: process.env.SQLITE_PATH || defaultSqlitePath,
  DATABASE_URL: process.env.DATABASE_URL || '',
  MONGODB_URI: process.env.MONGODB_URI || '',
  SUPABASE_URL: (process.env.SUPABASE_URL || '').trim(),
  SUPABASE_SERVICE_ROLE_KEY: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  SUPABASE_ANON_KEY: (process.env.SUPABASE_ANON_KEY || '').trim(),
  SUPABASE_KEY: (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim(),
  MAX_UPLOAD_SIZE_MB: Number(process.env.MAX_UPLOAD_SIZE_MB || 5),
  PAYMENT_MODE: process.env.PAYMENT_MODE || 'simulated',
  RAZORPAY_KEY_ID: (process.env.RAZORPAY_KEY_ID || '').trim(),
  RAZORPAY_KEY_SECRET: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  ROOT_DIR: path.resolve(__dirname, '../..'),
  UPLOAD_DIR: defaultUploadDir
};
