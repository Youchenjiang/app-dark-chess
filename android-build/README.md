# Android 安裝檔

GitHub 會把工作分支編譯成可以裝到手機上的 APK，設定在 `.github/workflows/android-apk.yml`。

## 第一次：同意 Android SDK 條款

編譯會用到 Google 的 Android SDK，條款要由專案的擁有者自己看過並同意：
<https://developer.android.com/studio/terms>

同意的方法是由擁有者自己在這個資料夾新增 `sdk-terms.md`，內容是：

```
I-accept-the-Android-SDK-License-Agreement
```

沒有這個檔案，編譯會直接停止。加進去之後會自動開始第一次編譯。

## 出新版本

```
node scripts/raise-version.js middle
```

- `middle`：多會做一件事，中間的數字加一
- `last`：修好或做得更順，最後的數字加一
- `first`：整個 App 大改

先在 `CHANGELOG.md` 的 Unreleased 最上面寫一到三行這版更新，會出現在設定頁和 Release。這個指令會一起改 `version.json`、`package.json` 和更新紀錄，
提交後就會自動編譯 `tricrown-(版本).apk`。

## 不換版本，只編一次來試

修改這個資料夾裡的 `request.md`，寫上日期或原因。檔名會多一段提交編號，例如 `tricrown-1.1.0-2e43bb0.apk`。

## 放到 Release，讓手機直接下載

把 `release.json` 改成要公開的版本和它的編譯編號，就會放到公開的預先發行頁（`.github/workflows/android-release.yml`）。
標題、說明和檔名都從 `version.json` 來。任何人都能下載，不用登入，所以每次都要由專案的擁有者同意後才改。

- `version`：例如 `1.1.0`
- `runId`：哪一次編譯

## 注意

- 安裝檔放在 GitHub 的 Actions 頁面，保留 30 天。專案是公開的，登入 GitHub 的人都能下載。
- 安裝檔用 Expo 範本附的測試金鑰簽署，只適合試玩，不能上架。
