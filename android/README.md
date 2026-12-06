# SEW Admin (Android)

A Trusted Web Activity that opens https://smartew.in/admin/ full screen and shows
booking notifications. `.github/workflows/android.yml` builds an unsigned release APK
(`android/dist/app-release-unsigned.apk`) on every change in this folder. It is then
signed with the private release key (kept outside this repository) and published as
`app/smartew-admin.apk`, downloadable at https://smartew.in/app/smartew-admin.apk.

`/.well-known/assetlinks.json` must contain the SHA-256 fingerprint of that release key.
