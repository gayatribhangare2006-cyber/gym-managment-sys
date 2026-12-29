import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { getJwtSecret } from './auth/token.js';

const port = Number(process.env.PORT ?? 4000);
const mongoUri = process.env.MONGODB_URI;

if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port.');
if (!mongoUri) throw new Error('MONGODB_URI must be configured.');
getJwtSecret();

await connectDatabase(mongoUri);
const app = createApp();
const server = app.listen(port, () => console.info(`Gym Management API listening on port ${port}`));

async function shutdown(signal: string) {
  console.info(`Received ${signal}; closing API server.`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
