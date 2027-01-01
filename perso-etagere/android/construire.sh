#!/bin/sh
# Construit l'APK sans Android Studio. Paquets Ubuntu : aapt apksigner zipalign dalvik-exchange default-jdk-headless
# Usage : construire.sh android.jar cle.jks fichier-mot-de-passe sortie.apk
# android.jar : org.robolectric:android-all (Maven Central) ou celui du SDK. La clé ne doit jamais être dans ce dépôt.
set -eu
ici=$(cd "$(dirname "$0")" && pwd); t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
aapt2 compile --dir "$ici/res" -o "$t/res.zip"
aapt2 link -I "$1" --manifest "$ici/AndroidManifest.xml" -o "$t/a.apk" "$t/res.zip"
javac --release 8 -nowarn -encoding UTF-8 -cp "$1" -d "$t/classes" $(find "$ici/src" -name '*.java')
dalvik-exchange --dex --min-sdk-version=29 --output="$t/classes.dex" "$t/classes"
(cd "$t" && python3 -I -c "import zipfile; zipfile.ZipFile('a.apk','a',zipfile.ZIP_DEFLATED).write('classes.dex')")
zipalign -f 4 "$t/a.apk" "$t/b.apk"
apksigner sign --ks "$2" --ks-pass "file:$3" --v4-signing-enabled false --out "$4" "$t/b.apk"
apksigner verify --min-sdk-version 29 "$4"
