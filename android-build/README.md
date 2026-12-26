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

## 之後：再編一次

修改這個資料夾裡的 `request.md`（沒有就新增），寫上日期或原因，就會用當下的程式再編一次。

## 注意

- 安裝檔放在 GitHub 的 Actions 頁面，保留 30 天。專案是公開的，登入 GitHub 的人都能下載。
- 安裝檔用 Expo 範本附的測試金鑰簽署，只適合試玩，不能上架。
