import fs from 'node:fs';
import path from 'node:path';
import { parseConfig } from './config';

// Load backend/.env when it exists. Variables already set in the environment
// (for example on Render) take precedence over the file.
const envFile = path.resolve(__dirname, '../../.env');
const envFileFound = fs.existsSync(envFile);
if (envFileFound) {
  process.loadEnvFile(envFile);
}

// The location of the .env file is not secret and makes a missing file obvious in the error.
export const config = parseConfig(
  process.env,
  `.env file ${envFileFound ? 'found' : 'NOT found'} at ${envFile}`,
);
