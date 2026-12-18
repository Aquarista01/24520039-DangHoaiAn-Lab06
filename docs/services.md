# Local integration checks

Run from the root after npm ci. These opt-in checks are separate from GitHub Actions. The ordinary Replay demo only needs npm run dev. Use disposable local data. No external service accounts are required.

## Browser telemetry

Stop the app and run `npm.cmd run test:sentry`. The script builds a separate preview, configures a temporary loopback DSN, throws a controlled error in Chrome and checks the received event for removed user, request and breadcrumb fields. It also requires LCP, INP and CLS messages. This tests the installed Sentry SDK and event transport. Dashboard delivery is unverified.

## Auth, media and events

The following environment reproduced the [service checks](evidence/services.txt) on Windows. Use PowerShell 7, Node 24, Docker Desktop and separate terminals for long-running processes. Check that ports are free first. Use a new .local directory or reuse your test settings without replacing existing credentials.

1. Start a dedicated MongoDB 7 instance on 127.0.0.1:27027. The test uses a randomly named database. The recorded run used mongod 7.0.24. Example for a local installation:

```powershell
New-Item -Force -ItemType Directory .local/db | Out-Null
mongod.exe --bind_ip 127.0.0.1 --port 27027 --dbpath .local/db --wiredTigerCacheSizeGB 0.25
```

2. Run the Firebase Authentication emulator with the demo project and UI disabled.

```powershell
New-Item -Force -ItemType Directory .local/emulators | Out-Null
Push-Location .local/emulators
'{"emulators":{"auth":{"host":"127.0.0.1","port":19099},"ui":{"enabled":false},"hub":{"host":"127.0.0.1","port":14400},"logging":{"host":"127.0.0.1","port":14500}}}' | Set-Content -Encoding utf8NoBOM firebase.json
npx.cmd --yes firebase-tools@16 emulators:start --only auth --project demo-replay-lab06 --config firebase.json
Pop-Location
```

3. Generate disposable test settings once. The client reads only these settings for S3 and Pusher. No real AWS, Pusher or Firebase secrets belong here.

```powershell
if (Test-Path .local/.env.services) { throw 'Existing test settings found' }
function New-ReplayTestValue { [guid]::NewGuid().ToString('N') }
$env:SOKETI_DEFAULT_APP_ID = '12345'
$env:SOKETI_DEFAULT_APP_KEY = New-ReplayTestValue
$env:SOKETI_DEFAULT_APP_SECRET = New-ReplayTestValue
@(
  "AWS_ACCESS_KEY_ID=$(New-ReplayTestValue)"
  "AWS_SECRET_ACCESS_KEY=$(New-ReplayTestValue)"
  "PUSHER_APP_ID=$env:SOKETI_DEFAULT_APP_ID"
  "VITE_PUSHER_KEY=$env:SOKETI_DEFAULT_APP_KEY"
  "PUSHER_SECRET=$env:SOKETI_DEFAULT_APP_SECRET"
) | Set-Content -Encoding utf8NoBOM .local/.env.services
docker run --rm -d --name replay-lab06-ws -p 127.0.0.1:16001:6001 -e SOKETI_DEFAULT_APP_ID -e SOKETI_DEFAULT_APP_KEY -e SOKETI_DEFAULT_APP_SECRET quay.io/soketi/soketi:1.6-16-alpine
docker run --rm -d --name replay-lab06-s3server -p 127.0.0.1:18333:8333 --env-file .local/.env.services --entrypoint /usr/bin/weed chrislusf/seaweedfs@sha256:4e61d15fd35994cb1e43e1e553dff106794841fd9a99ade2fc8c8bfce4d7872d mini -dir=/tmp -bucket=replay-lab06
```

4. Once the services are ready, run `npm.cmd run test:services`. The Firebase SDK registers and signs in a test user. Firebase Admin checks the token. The API signs a PUT to SeaweedFS using the AWS SDK. A forged object fails publication with HTTP 400 and zero posts. A valid image is copied to its final key. The test compares the API response, MongoDB-backed feed and Pusher JS event delivered by Soketi. Stop the containers with `docker stop replay-lab06-ws replay-lab06-s3server` and stop the foreground servers with Ctrl+C.

The test uses synthetic CDN URLs. It cannot verify AWS IAM, browser-to-S3 CORS, distribution permissions, hosted Firebase, Atlas or Pusher Channels. Keep emulated tokens out of cloud mode.

## Read-only model exercise

Use a local llama.cpp server with a tool-capable chat template. This run used llama.cpp b13435 and [Qwen3 0.6B GGUF](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF), Q8_0 with SHA-256 `9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031`. Binaries and weights are excluded from Git.

```powershell
.local/llama/llama-server.exe --reasoning off --jinja -c 4096 -t 3 --parallel 1 --alias replay-local --host 127.0.0.1 --port 18085 -m .local/model.gguf
# In a second terminal
npm.cmd run qa:local
```

The model must call audit_wcag_buttons for the broken fixture and suggest one native Save button. The second prompt gives it the intended handler. Only a matching suggestion for a reported rule passes. See the [two-step result](evidence/qa-local.json). This is a constrained inference test, not an autonomous review of Replay. Output can vary. No edit is performed. The full agent's 15-step limit and approval behavior are tested separately with a scripted model. Hosted model use is optional and may incur charges.

