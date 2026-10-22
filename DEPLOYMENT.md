# Fresh Ubuntu EC2 deployment (Hinglish guide)

Same flow: **main push -> GitHub Actions -> SSH -> Docker build on EC2 -> Nginx**.
AWS account ID, ECR, IAM access keys aur local Node installation required nahi hain.
Commands Ubuntu 22.04/24.04 LTS ke liye hain. Node 24 Docker image ke andar install hota hai.
Ye guide fresh instance ke liye hai. Commands ko numbered order mein follow karo.

## 1. AWS console: instance aur networking

- Ubuntu instance ka login user normally `ubuntu` hai.
- Instance ke saath Elastic IP attach karo, taaki stop/start par IP change na ho.
- Security group inbound: TCP 22 (SSH), 80 (HTTP), 443 (HTTPS).
- SSH ke liye apna public IP allow karo. GitHub-hosted Actions runner ko bhi port 22 tak pahunchna hoga; sirf apna IP allow karne par automatic deploy timeout hoga. Restricted SSH access ke liye reachable self-hosted runner ya suitable runner IP rules use karo. GitHub runner IPs dynamic hote hain.
- Ports 5000 aur 27017 public open mat karo. Backend sirf loopback par publish hota hai.
- Outbound DNS/HTTPS aur MongoDB cluster access available rehna chahiye.
- SSH key pair ki `.pem` file ready rakho. Secrets/private keys chat ya repository mein paste mat karo.

## 2. Laptop se SSH connect karo

Windows PowerShell mein apni key path aur new IP replace karo:

```powershell
ssh -i "C:\path\new-server-key.pem" ubuntu@NEW_ELASTIC_IP
```

Ab neeche ke Linux commands **new Ubuntu instance** par run karo:

```bash
sudo apt-get update
sudo apt-get install -y git ca-certificates
mkdir -p ~/.ssh
chmod 700 ~/.ssh
ssh-keygen -t ed25519 -C "school-fee-ec2-deploy" -f ~/.ssh/id_ed25519 -N ""
cat ~/.ssh/id_ed25519.pub
```

Ye fresh server par ek baar run karna hai; existing key ho to overwrite mat karna.
Public key copy karo -> backend GitHub repo -> **Settings -> Deploy keys -> Add deploy key**.
Title: `Ubuntu EC2`. **Allow write access unchecked** rakho.
Ye key EC2 -> GitHub code download ke liye hai; EC2 login ki `.pem` key alag hai.

```bash
ssh -T git@github.com
```

First connection par GitHub host fingerprint ko [official fingerprints](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints) se compare karke `yes` karo.
`successfully authenticated ... does not provide shell access` successful result hai; exit code 1 normal hai.

## 3. Code changes main par bhejo

**Push se pehle section 4 ke GitHub secrets new instance ke values se replace karo**, taaki push old server par deploy na kare.
Agar initial push ke waqt server setup pending ho,
Actions ka first run fail ho sakta hai; setup ke baad manually **Run workflow** karna hai.

Laptop ke backend repository folder mein:

```powershell
git status
git add .github/workflows/deploy.yml .dockerignore .gitattributes .gitignore Dockerfile docker-compose.yml nginx/school-fee.conf .env.production.example scripts/setup-ubuntu.sh scripts/deploy.sh scripts/deployRemote.js scripts/validateDeploymentEnv.js tests/deployment.test.js tests/deployRemote.test.js DEPLOYMENT.md
git commit -m "Support fresh Ubuntu EC2 deployment"
git push origin HEAD:main
```

Protected main ho to normal PR/merge process use karo. Repo doosre GitHub account mein transfer/copy kiya ho to
neeche clone URL ko new repo URL se replace karo; workflow apne repository ka naam automatically use karta hai.

## 4. GitHub Actions settings update karo

Backend repo -> **Settings -> Secrets and variables -> Actions -> Repository secrets**:

| Secret | Value |
| --- | --- |
| `EC2_HOST` | New instance ka Elastic/public IPv4; `https://` nahi |
| `EC2_USER` | `ubuntu` |
| `EC2_SSH_KEY` | New EC2 login `.pem` ki full private-key contents, BEGIN/END lines included |
| `EC2_HOST_FINGERPRINT` | Neeche command ka `SHA256:...` field |
| `ENV_FILE` | Complete production env contents, next section ke according |

Fingerprint **new instance par**:

```bash
sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub -E sha256
```

Workflow standard OpenSSH use karta hai. ED25519, ECDSA ya RSA mein se kisi available host key ka
trusted fingerprint save kar sakte ho; script exact matching key type select karta hai.
Sirf `SHA256:...` field paste karo, `(ED25519)`/key size/comment nahi.
Scanned keys ko automatically trust nahi karta: saved fingerprint match hona required hai,
aur connection mein `StrictHostKeyChecking=yes` rehta hai.
Reference: [OpenSSH host-key configuration](https://man.openbsd.org/ssh_config#HostKeyAlgorithms).

`.pem` file local text editor se open karke secret mein paste karo. File ko repository mein upload mat karo.
Existing secrets ko new instance values se replace karna zaroori hai; old server otherwise deploy target reh sakta hai.

Same backend domain rakho to extra variable required nahi hai: default `backend.aksharapublicschool.net` hai.
Different domain ho to **Actions -> Variables -> Repository variable** add karo:

```text
BACKEND_DOMAIN=api.yourdomain.com
```

Variable ka name `BACKEND_DOMAIN` aur value sirf `api.yourdomain.com` hoga.
Initial manual deploy mein bhi wahi domain use karna. Nginx config first deploy par create hoti hai;
baad mein domain badalne par `/etc/nginx/conf.d/school-fee.conf` manually edit karke new certificate issue karo.

## 5. New instance par clone aur Ubuntu setup

Ye commands **Ubuntu SSH terminal** mein run karo, laptop par nahi:

```bash
git clone git@github.com:harsh-seekneo/school-fee-server.git ~/school-fee-backend
cd ~/school-fee-backend
bash scripts/setup-ubuntu.sh
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production
```

New GitHub account/repo ho to clone URL replace karo. Folder pehle clone kiya hai to dobara clone mat karo;
`cd ~/school-fee-backend && git pull --ff-only origin main` se updated scripts lao, provided checkout main branch par hai.
Actions deploy ke baad checkout detached hota hai; us case mein manual update ke liye
`git fetch origin main && git checkout --detach origin/main` use karo.

Env template mein:

- `NODE_ENV=production` aur **`PORT=5000`** rakho.
- `MONGODB_URI`: existing production URI use karoge to existing students/payments/users continue rahenge.
  Atlas Network Access mein **new Elastic IP/32** allow karo. DB credentials aur DB name correct hone chahiye.
  Password mein reserved URI characters hon to percent-encode karo.
- Docker ke andar `127.0.0.1`/`localhost` database host ke liye old EC2 ko refer nahi karta.
  Agar MongoDB old EC2 par installed tha, neeche data-migration section follow karna; sirf backend deploy se DB move nahi hoti.
- Existing production JWT secrets, issuer/audience aur cookie settings retain karna easiest migration hai.
  New secrets chahiye to `openssl rand -hex 32` **do baar** run karke alag access/refresh secrets banao.
  Secrets change karne par users ko login dobara karna hoga.
- `CORS_ORIGIN`: actual frontend origin(s), comma-separated, trailing slash/path ke bina.
- HTTPS par `COOKIE_SECURE=true`. Same parent domain wale frontend/backend ke liye `COOKIE_SAME_SITE=lax`.
  Completely different frontend/backend sites ho to `COOKIE_SAME_SITE=none` with HTTPS; browser cookie policies bhi apply hongi.
- `COOKIE_DOMAIN=` blank host-only cookies ke liye sahi hai; existing cross-subdomain requirement ho to existing valid value retain karo.
- Docker env format **`KEY=value`**, quotes/export/inline comments nahi. Example: `APP_NAME=School Fee Management System`.

Save: Ctrl+O, Enter, Ctrl+X. **Isi complete env content ko GitHub secret `ENV_FILE` mein bhi save karo.**
Future Actions deployments local `.env.production` ko `ENV_FILE` secret se overwrite karenge.

## 6. Existing data aur uploaded logos preserve karo

**Existing Atlas/remote MongoDB reuse kar rahe ho:** DB import/seed required nahi. New IP allow karo aur same URI use karo.
Existing production database par `npm run seed`, `seed:fresh` ya sample CSV import mat run karo.

**MongoDB old EC2 par local thi, ya new cluster use karna hai:** writes temporarily pause karo, old DB ka verified
backup lo, MongoDB Database Tools ke `mongodump`/`mongorestore` se selected DB ko new MongoDB deployment par move karo,
then URI update karo. Old/new DB location aur credentials ke bina exact restore command decide nahi hota.
New empty DB URI dene se old school records automatically nahi aayenge. Old instance delete mat karo jab tak verify na ho.

**Uploaded school logos:** old flow mein uploads container ke andar the. Old server par:

```bash
mkdir -p ~/school-fee-upload-backup
sudo docker cp school-fee-backend:/app/public/uploads/. ~/school-fee-upload-backup/
sudo chown -R "$(id -u):$(id -g)" ~/school-fee-upload-backup
tar -czf ~/school-fee-uploads.tar.gz -C ~/school-fee-upload-backup .
```

Laptop PowerShell se old server backup download aur new server par upload karo (paths/IPs replace karo):

```powershell
scp -i "C:\path\old-key.pem" OLD_USER@OLD_IP:~/school-fee-uploads.tar.gz .
scp -i "C:\path\new-server-key.pem" .\school-fee-uploads.tar.gz ubuntu@NEW_ELASTIC_IP:~/
```

New Ubuntu par, first deploy se pehle:

```bash
mkdir -p ~/school-fee-backend/public/uploads
tar -xzf ~/school-fee-uploads.tar.gz -C ~/school-fee-backend/public/uploads
```

Old server par uploads folder missing/empty hai to migration skip kar sakte ho.
New deployments `~/school-fee-backend/public/uploads` ko container mein mount karte hain, isliye container replace hone par files stay karti hain.
Regular backups mein DB **aur** ye uploads folder dono include karo.

## 7. First deployment aur local health check

New Ubuntu par:

```bash
cd ~/school-fee-backend
bash scripts/deploy.sh
curl -f http://127.0.0.1:5000/health
curl -f -H 'Host: backend.aksharapublicschool.net' http://127.0.0.1/health
sudo docker ps
```

Different domain ho to deploy command aur Host header replace karo:

```bash
BACKEND_DOMAIN=api.yourdomain.com bash scripts/deploy.sh
```

Image build aur env validation pehle hoti hai. New container health check fail ho to previous container restore hota hai.
Container switch mein short downtime possible hai. First deployment par previous container nahi hota, so failure ko logs se fix karo.
Automatic rollback container ko restore karta hai; `.env.production`/Git checkout ko revert nahi karta.
Health check app startup/HTTP check hai; login, database records aur payment flow ko neeche manually verify karo.

## 8. DNS new instance par point karo, phir HTTPS

DNS provider par backend domain ka **A record** new Elastic IP par set karo.
AWS account change hone se existing DNS zone automatically transfer nahi hoti: current DNS account mein record update kar sakte ho.
Route 53 zone bhi move kar rahe ho to nameservers/registrar delegation separately migrate karna.
Stale AAAA record ho to new IPv6 setup ke according update/remove karo.

```bash
getent ahostsv4 backend.aksharapublicschool.net
```

Domain new IP resolve kare aur internet se port 80 reachable ho, tab Ubuntu par:

```bash
sudo apt-get install -y snapd
sudo snap install --classic certbot
sudo /snap/bin/certbot --nginx --redirect -d backend.aksharapublicschool.net
sudo /snap/bin/certbot renew --dry-run
curl -f https://backend.aksharapublicschool.net/health
```

Prompt par email/terms complete karo. Different domain ho to command mein bhi replace karo.
Snap Certbot renewal schedule manage karta hai. Future deployments Certbot-edited Nginx file overwrite nahi karte.
Ubuntu reference: [Obtain TLS certificates](https://ubuntu.com/server/docs/how-to/security/obtain-tls-certificates/).

Same API domain hai to frontend URL change required nahi. Different domain hai to frontend API base URL update/redeploy karo.
Browser se login, students list, existing fees/payments, reports aur school logo verify karo.
Cutover successful aur backups verified hone ke baad hi old instance stop/delete karo.

## 9. Automatic deploy verify karo

GitHub -> **Actions -> Deploy School Fee Backend -> Run workflow -> main**.
Uske baad har main push par same deployment process chalega.
Node/Docker/Nginx laptop par install karna required nahi; server dependencies one-time setup mein aa jaati hain.

## Useful commands / troubleshooting

```bash
cd ~/school-fee-backend
sudo docker logs --tail 100 school-fee-backend
sudo docker inspect --format '{{.State.Health.Status}}' school-fee-backend
sudo nginx -t
sudo systemctl status docker nginx --no-pager
sudo tail -n 100 /var/log/nginx/error.log
df -h
```

- SSH timeout: EC2 IP, security group/runner access aur instance status check karo.
- `Permission denied (publickey)` from GitHub Actions: `EC2_USER=ubuntu`, correct new `.pem`, authorized login key check karo.
- Same error during `git fetch`: EC2-generated public key ko correct GitHub repo ka read-only deploy key add karo.
- Fingerprint mismatch: `EC2_HOST` ka IP actual new instance se verify karo. New instance par
  `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub -E sha256` ka SHA256 field secret mein save karo.
  Updated workflow sab supported types mein saved fingerprint match karta hai; none match ho to observed public
  fingerprints log mein dega. Unhe instance ke trusted output se compare karo; blindly copy mat karo.
  SSH keys/host change hone par secret update karna padta hai. Secret kisi doosre scope mein override to nahi ho raha, woh bhi check karo.
  Workflow fix push hone ke baad **new run** start karo; old failed run ko re-run karne se old workflow use hota hai.
- Health timeout/502: MongoDB URI, Atlas allowlist, outbound network aur logs check karo. Env `PORT` 5000 hona chahiye.
- Login browser mein fail: frontend origin, HTTPS, cookies aur frontend API URL check karo.
- Upload 413: first deploy ka Nginx config 3 MB request limit rakhta hai; app logo limit 2 MB hai.
- New code faulty: previous known-good commit ka normal revert main par push karke redeploy karo.
- Docker images time ke saath disk use karengi; disk inspect karo. Cleanup ke liye old unused images carefully remove karo;
  uploads folder/database ko delete mat karo. Compose optional config hai; normal flow `scripts/deploy.sh` hai, dono ko saath mat run karo.

Local verification limit: this workspace has no Docker daemon/Ubuntu EC2 connection, so the live image build,
real MongoDB connectivity, certificate issuance and remote deployment must be verified on your new instance.
Run `node --test tests/deployment.test.js tests/deployRemote.test.js` for deployment checks. Bash-dependent rollout/rollback tests skip when
Bash cannot run locally; the GitHub Actions validation job runs these on Ubuntu before deployment.
