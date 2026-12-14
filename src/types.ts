export interface EmailMessage {
  id: string;
  from: string;
  subject: string;
  intro: string;
  text: string;
  otp: string;
  time: string;
}

export interface TempAccount {
  email: string;
  password: string;
  token: string;
  accountId: string;
  isLiveApi: boolean;
}

export type MainTab = 'inbox' | 'overlay' | 'apk';

export type MockAppId = 'facebook' | 'tiktok' | 'instagram' | 'verify';

export interface ApkBuildConfig {
  appName: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  minSdk: number;
  targetSdk: number;
  enableFloatingOverlay: boolean;
  enableAutoOtpCopy: boolean;
}

export interface ToastItem {
  id: string;
  message: string;
  variant: 'success' | 'info' | 'error';
}
