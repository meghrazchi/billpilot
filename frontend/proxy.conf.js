const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

/** The API port comes from backend/.env, so it only has to be changed in one place. */
const env = join(__dirname, '../backend/.env');
const port = (existsSync(env) && /^SERVER_PORT=(\d+)/m.exec(readFileSync(env, 'utf8'))?.[1]) || 8080;

module.exports = {
  '/api': { target: `http://localhost:${port}`, secure: false, changeOrigin: true }
};
