/**
 * React 运行期间的主题入口：同步 Redux 显示偏好，并统一配置 Ant Design 主题、语言、运行时样式和消息/弹窗上下文。
 * HTML 首屏脚本只提前设置画布与文字颜色；此处在首次提交时补齐完整变量，随后响应配置和系统外观变化。
 * 只负责显示同步，主题保存和失败回退由偏好状态机处理，启动缓存由入口订阅维护。
 */
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import {
  StyleProvider,
  legacyLogicalPropertiesTransformer,
  autoPrefixTransformer,
} from '@ant-design/cssinjs';
import { useLayoutEffect, useMemo, type ReactNode } from 'react';
import { useAppSelector } from '@/store/hooks';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { createAppTheme, applyTheme } from '@/styles/theme';
import { UserLoadingIndicator } from '@/components/LoadingIndicator/UserLoadingIndicator';

// Vite 无法转换运行时生成的 CSS，由唯一的 StyleProvider 为 Chrome 86 转换逻辑属性并生成前缀。
const styleTransformers = [legacyLogicalPropertiesTransformer, autoPrefixTransformer];
const spinConfig = { indicator: <UserLoadingIndicator /> };
// 全局文字提示默认隐藏箭头；个别 Tooltip 可通过自身 arrow 属性覆盖。
const tooltipConfig = { arrow: false };
// 独立分页与表格内分页共用页码间距，数字等宽以稳定分页布局。
const paginationConfig = { classNames: { root: 'gap-1 tabular-nums [&>li]:m-0!' } };

/** 在应用挂载期间，让组件外的调用也能使用当前主题和语言下的提示实例。 */
function WindowAppFeedback() {
  const { message, modal, notification } = AntdApp.useApp();

  useLayoutEffect(() => {
    Object.assign(window, { $message: message, $modal: modal, $notification: notification });
    return () => {
      if (window.$message === message) delete window.$message;
      if (window.$modal === modal) delete window.$modal;
      if (window.$notification === notification) delete window.$notification;
    };
  }, [message, modal, notification]);

  return null;
}

/** 包住路由加载骨架与正式页面，使加载等待、导航和设置切换使用同一套主题。 */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const mode = useAppSelector((state) => state.preferences.themeMode);
  // system 仅在显示时解析为 light/dark，不能把解析结果写回 Redux，否则会丢失跟随系统的选择。
  const resolvedTheme = useResolvedTheme(mode);
  // 两类圆角独立：面板圆角只影响 CSS 变量，控件圆角还参与 Ant Design token 计算。
  // 优先读取滑块预览值；预览清空后直接回到已提交值，不另建一份派生状态。
  const borderRadius = useAppSelector(
    (state) => state.preferences.previewBorderRadius ?? state.preferences.borderRadius,
  );
  const controlBorderRadius = useAppSelector(
    (state) =>
      state.preferences.previewControlBorderRadius ?? state.preferences.controlBorderRadius,
  );
  // 配置对象保持稳定，避免面板圆角预览等无关更新反复触发 Ant Design 主题计算与样式生成。
  const appTheme = useMemo(
    () => createAppTheme(resolvedTheme, controlBorderRadius),
    [resolvedTheme, controlBorderRadius],
  );
  // 根节点样式属于外部 DOM 同步，放在提交阶段而非渲染期间。
  // useLayoutEffect 在此次提交后的绘制前补齐变量，避免骨架或页面先使用缺失的颜色、圆角。
  // 组件经 ConfigProvider 使用 token，UnoCSS 和挂载到 body 的弹层经根节点变量使用相同配色。
  useLayoutEffect(() => {
    applyTheme(resolvedTheme, borderRadius, controlBorderRadius);
  }, [resolvedTheme, borderRadius, controlBorderRadius]);
  return (
    <StyleProvider hashPriority="high" transformers={styleTransformers}>
      <ConfigProvider
        locale={zhCN}
        theme={appTheme}
        spin={spinConfig}
        tooltip={tooltipConfig}
        pagination={paginationConfig}
      >
        <AntdApp component={false}>
          <WindowAppFeedback />
          {children}
        </AntdApp>
      </ConfigProvider>
    </StyleProvider>
  );
}
