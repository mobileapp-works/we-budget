# Expo のビルド回数を使わない iOS ビルドと、EAS Update（WeBudget）

Expo の無料プランのビルドは iOS が月 15 回まで。足りなくなるので、次の 2 つを足す（2026-12-17）。
みんなの問題集（mobileapp-works/minna-no-mondaishu）と同じやり方。

| 方法 | 何ができるか | 無料の範囲（2026-12-17 に確認） |
| --- | --- | --- |
| Codemagic | Codemagic の Mac で `eas build --local` を動かし、できた ipa を App Store Connect に上げる。Expo のビルド回数は使わない | 個人の無料プランで Mac mini M2 が月 250 分（2026-12-16 から）、毎月 1 日にリセット。**全アプリで共有**。超えた分は有料になるので、支払い方法は登録しない |
| EAS Update | JavaScript・画像・文言だけの直しを、ビルドと審査なしでアプリに届ける | Expo の無料プランで 1,000 MAU・帯域 100 GiB |

1 回のビルドは 15〜25 分ほどの見込み。250 分なら全アプリ合わせて月およそ 10 回。

## Codemagic でビルドする

設定は [`codemagic.yaml`](../codemagic.yaml) の `ios-production`。

- 自動では動かない。Codemagic の画面で `ios-production` を選んで「Start new build」を押したときだけ動く（`triggering` を書いていない）。
- 署名は Expo に保存してある証明書とプロファイルをそのまま使う（`eas build --local` が Expo からダウンロードする）。
- ビルド番号は Expo 側で 1 つ増える（`appVersionSource: remote` と `autoIncrement`）。EAS のクラウドビルドと番号がぶつからない。
- `EXPO_PUBLIC_*` の値は、これまでどおり `eas.json` の production プロファイルの `env` から入る。
- App Store Connect に上げるところまで。審査への提出は App Store Connect の画面でする。

Codemagic 側で一度だけ用意するもの：

1. Codemagic の GitHub 連携でこのリポジトリへのアクセスを足し、アプリとして追加する。
2. アプリの Environment variables に、グループ名 `expo`・変数名 `EXPO_TOKEN`（Secret）で Expo のアクセストークンを入れる（本田さんが入力）。
3. App Store Connect API キーの連携 `asc-api-key` はアカウントで 1 つ。問題集で登録したものをそのまま使う。

## EAS Update で JS の直しを届ける

`expo-updates` を入れ、`runtimeVersion` は `appVersion`（`app.json` の `version`）にした。チャンネルは `eas.json` で production / preview。

- **効くのは expo-updates を入れたあとのビルドから。** いまストアにある版には届かない。
- 届けられるのは JavaScript・画像・文言だけ。ネイティブのライブラリや `app.json` のネイティブ設定（権限の文言・プラグイン）を変えたら、必ず `version` を上げてビルドし直す。上げずに Update を出すと、古いアプリで落ちる。
- 出し方（Windows の PC でも動く。出す前に本田さんの OK を取る）：

```bash
npm run update:production -- "直した内容"
```

`EXPO_PUBLIC_*` の値は `eas.json` のビルドプロファイルにあり、`eas update` はそれを読まない。このスクリプト（`scripts/eas-update.mjs`）が production の `env` を入れてから `eas update --channel production` を動かす。`npx eas-cli update` を直接たたくと値が空の JS が届くので使わない。

- 届き方：アプリを起動したときに確認し、次の起動で新しい JS に切り替わる。
- 戻すとき：`npx eas-cli@latest update:rollback`、または前のコミットで出し直す。
