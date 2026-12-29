set -eu
certificate=/certificate/database.crt
key=/key/database.key
if [ -s "$certificate" ] && [ -s "$key" ]; then exit 0; fi
umask 077
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 \
  -subj /CN=database -addext subjectAltName=DNS:database \
  -keyout "$key" -out "$certificate"
chmod 444 "$certificate"
chown postgres:postgres "$key"
