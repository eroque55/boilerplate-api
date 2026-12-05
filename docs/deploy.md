# Deploy to a VM with pm2

The API runs as a plain Node process on a Linux VM, kept alive by
[pm2](https://pm2.keymetrics.io/). A deploy is: fetch the commit, install,
build, apply the migrations, `pm2 reload`. `reload` starts the new process
before stopping the old one, so the API stays up during the deploy.

## One-time VM setup

1. Install Node 24 (the version in `.nvmrc`), Yarn 1 and pm2:

   ```bash
   npm install -g yarn pm2
   ```

2. Clone the repository, for example into `/srv/api`, as the user that will
   run the API.

3. Create `/srv/api/.env` with the production values. It is never committed.

   ```bash
   NODE_ENV=production
   PORT=3333
   CORS_ORIGINS=https://app.example.com
   DATABASE_URL=postgresql://app:…@pooler.example.com:6432/app
   DIRECT_DATABASE_URL=postgresql://app:…@db.example.com:5432/app?sslmode=require&sslcert=/srv/api/ca.pem&sslaccept=strict
   DATABASE_CA_CERT="-----BEGIN CERTIFICATE-----
   …
   -----END CERTIFICATE-----"
   JWT_ACCESS_SECRET=…   # openssl rand -base64 48
   LOG_LEVEL=info
   ```

   The README explains the two database URLs and the CA certificate.

4. Add `ecosystem.config.cjs` next to `.env` (or commit it, if it holds no
   secrets):

   ```js
   module.exports = {
     apps: [
       {
         name: 'api',
         script: 'dist/main.js',
         cwd: '/srv/api',
         instances: 1,
         exec_mode: 'fork',
         max_memory_restart: '512M',
         kill_timeout: 10000,
       },
     ],
   };
   ```

   The app loads `.env` itself (`ConfigModule`), so pm2 needs no `env` block.
   `kill_timeout` gives the shutdown hooks time to close the database pool.
   For several instances, use `exec_mode: 'cluster'` and raise `instances`.

5. First build and start, then make pm2 survive a reboot:

   ```bash
   cd /srv/api
   yarn install --frozen-lockfile
   yarn build
   yarn db:deploy
   pm2 start ecosystem.config.cjs
   pm2 save
   pm2 startup   # prints a command to run once with sudo
   ```

6. Put a reverse proxy (nginx, Caddy) in front of port 3333 for TLS. `main.ts`
   trusts one proxy hop; change `trust proxy` if there are more.

## Every deploy

```bash
cd /srv/api
git fetch origin main
git reset --hard origin/main
yarn install --frozen-lockfile
yarn build
yarn db:deploy
pm2 reload ecosystem.config.cjs --update-env
```

`yarn db:deploy` runs before the reload, so the new code never starts against
an old schema. Keep each migration compatible with the code still running (add
a column in one deploy, drop the old one in a later deploy), since the old
process serves requests until the reload.

Check the result with `pm2 status`, `pm2 logs api` and `GET /health/ready`.

## From GitHub Actions

[deploy-workflow.example.yml](./deploy-workflow.example.yml) runs the steps
above over SSH after CI passes on `main`. Copy it to
`.github/workflows/deploy.yml` and add these repository secrets:

| Secret               | Value                                        |
| -------------------- | -------------------------------------------- |
| `DEPLOY_HOST`        | The VM's address                             |
| `DEPLOY_USER`        | The user that owns `/srv/api` and runs pm2   |
| `DEPLOY_SSH_KEY`     | A private key whose public half is on the VM |
| `DEPLOY_KNOWN_HOSTS` | Output of `ssh-keyscan <host>`; pins the VM  |
