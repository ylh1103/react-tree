import type { App } from 'antd';

type AppFeedback = ReturnType<typeof App.useApp>;

declare global {
  /** AppThemeProvider 挂载期间可用的 Ant Design 提示实例。 */
  interface Window {
    $message?: AppFeedback['message'];
    $modal?: AppFeedback['modal'];
    $notification?: AppFeedback['notification'];
  }
}
