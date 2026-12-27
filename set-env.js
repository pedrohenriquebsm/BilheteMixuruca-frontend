import { writeFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';

const dirPath = './src/environments';
const targetPath = join(dirPath, 'environment.ts');

if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true });
}

const readEnv = (name) => process.env[name] ?? '';

const envConfigFile = `
export const environment = {
    BACKEND_URL: '${readEnv('BACKEND_URL')}',
    ANALYTICS_DOMAIN: '${readEnv('ANALYTICS_DOMAIN')}',
    ANALYTICS_SCRIPT_SRC: '${readEnv('ANALYTICS_SCRIPT_SRC')}',
    VAPID_PUBLIC_KEY: '${readEnv('VAPID_PUBLIC_KEY')}',
    SENTRY_DSN: '${readEnv('SENTRY_DSN')}'
};
`;

writeFileSync(targetPath, envConfigFile, { encoding: 'utf8' });
console.log(`Environment file generated at ${targetPath}`);
