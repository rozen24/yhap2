import 'dotenv/config';

// Runs before any application code is loaded, so these win over .env.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST ?? 'postgresql://postgres:postgres@localhost:5432/yhap_lms_test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-test-access-secret-1234';
process.env.APP_SECRET = 'test-app-secret-test-app-secret-1234567';
process.env.WEB_ORIGINS = 'http://localhost:3000';
process.env.THROTTLE_DISABLED = 'true';
process.env.DEV_EXPOSE_OTP = 'true';
process.env.SMS_DRIVER = 'console';
process.env.UPLOAD_DIR = require('node:os').tmpdir() + '/yhap-test-uploads';
process.env.CHROME_PATH = '';
