import { createLogger, startHttpServer } from '@ismou-workspace/server-kit';
import { createContactsApp } from './contacts.app';
import { loadContactsConfig } from './contacts.config';
import { openContactsDatabase } from './database/contacts-database';

const logger = createLogger({ name: 'contacts-api' });
const config = loadContactsConfig();
const { database, close } = openContactsDatabase(config);
const app = createContactsApp({ database, config, logger, runBackgroundJobs: true });
startHttpServer({ app, port: config.port, name: 'contacts-api', logger, onShutdown: close });
