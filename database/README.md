# Database

MongoDB is optional. When `MONGODB_URI` is not set, the backend keeps recent dashboard state in memory and appends message events to `logs/messages.ndjson`.

Collections used when MongoDB is enabled:

- `messagelogs`
- `contactrules`

No manual migration is required for the initial version.
