/**
 * HTML 启动插件：统一注入字符集、主题、加载画面和首屏样式交接，避免配置层依赖两个插件的先后顺序。
 * 主题与图标初始化各自独立，只复用正式配置和校验函数；React 接管后仍由原 Provider 管理生命周期。
 */
import { userStorageKey } from '../src/utils/userStorage.ts';
import { createGenerator } from 'unocss';
import { minify } from 'vite';
import unoConfig from '../uno.config.ts';
import { renderBootstrapLoading } from './loading-bootstrap-view.tsx';
import {
  bootstrapLoadingKey,
  readLoadingStyle,
} from '../src/store/preferences/loadingBootstrap.ts';
import { loadingStyleIds } from '../src/types/loading.ts';
import { borderRadiusRange, defaultUserSettings } from '../src/types/preferences.ts';
import { formatFailureDetails } from '../src/utils/failureDetails.ts';
import { startBootstrapFailure } from '../src/utils/bootstrapFailure.ts';
import { parseStackTrace } from '../src/components/FailureDetails/parseStackTrace.ts';
import { getDiagnosticPreview } from '../src/components/FailureDetails/preview.ts';
import { completeBootstrapStylesheet, startBootstrapStyles } from '../src/utils/bootstrapStyles.ts';
import { appThemes, themeVariablesByMode } from '../src/styles/theme.ts';
import { theme } from 'antd';
import { parseThemeMode } from '../src/types/themeMode.ts';
import {
  bootstrapControlRadiusKey,
  bootstrapThemeKey,
  pendingThemeKey,
  readControlRadius,
} from '../src/store/preferences/themeBootstrap.ts';

/**
 * 浏览器首屏函数，源码会经 toString 内联；只能引用参数、函数内变量和浏览器全局对象。
 * 不可直接引用本模块的 import 或其他闭包变量，也不能等待网络请求或 React 挂载。
 * 只读缓存并设置最小样式，不安装系统外观监听、不写缓存，生命周期在本次同步执行后结束。
 */
function initializeTheme(
  scopeKey,
  parseCache,
  key,
  selectionKey,
  fallback,
  colorNames,
  colors,
  readRadius,
  radiusKey,
  radiusDefault,
  radiusRange,
) {
  try {
    let cached;
    try {
      const storage = window.localStorage;
      cached =
        parseCache(storage.getItem(scopeKey(selectionKey, storage))) ??
        parseCache(storage.getItem(scopeKey(key, storage))?.split('|', 1)[0]);
    } catch {
      // 获取 localStorage 本身也可能抛错，仍继续按系统主题绘制。
    }
    // 首屏脚本独立于 React 运行，只在此刻解析 system；持续跟随系统由 useResolvedTheme 负责。
    const appearance = cached ?? fallback;
    const resolved =
      appearance === 'system'
        ? typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : appearance;
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;
    let radius = radiusDefault;
    try {
      radius = readRadius(
        window.localStorage,
        scopeKey(radiusKey, window.localStorage),
        radiusDefault,
        radiusRange,
      );
    } catch {
      // 首次访问或存储不可读时沿用默认控件圆角，不影响启动恢复操作。
    }
    root.style.setProperty('--control-radius', `${radius}px`);
    // 启动失败页也使用正式主题 token，无需等待主样式或 Provider。
    const values = colors[resolved === 'dark' ? 1 : 0];
    colorNames.forEach((name, index) => root.style.setProperty(`--color-${name}`, values[index]));
    // UnoCSS 此时可能尚未下载，所以直接设置最小根节点样式；这部分不能依赖外部工具类。
    // 背景引用变量而非固定颜色，Provider 后续更新变量时，画布也会随之变化。
    root.style.backgroundColor = 'var(--color-canvas)';
    root.style.color = 'var(--color-text)';
  } catch {
    // 首屏配色是体验增强，系统外观或 DOM 操作异常时交由应用主题接管，不向外抛错。
  }
}

/**
 * 浏览器头部脚本：读取经过白名单校验的方案，在 HTML 解析出图标前设置显示条件。
 * 本函数通过 toString 写入 HTML，只能引用参数和浏览器全局对象，不能引用模块中的 import。
 * 缓存仅用于选择本次启动图标；不读取服务端配置，也不把回退值写回存储。
 */
function initializeLoading(scopeKey, readStyle, key, allowed, fallback) {
  let style = fallback;
  try {
    style = readStyle(window.localStorage, scopeKey(key, window.localStorage), allowed, fallback);
  } catch {
    // 获取存储对象本身也可能失败，使用默认图标。
  }
  document.documentElement.dataset.bootstrapLoadingStyle = style;
}

/** 只序列化构建时固定配置；转义 <，防止配置文本提前闭合 script 标签，用户缓存不参与拼接。 */
function serializeArguments(values) {
  return values.map((value) => JSON.stringify(value).replaceAll('<', '\\u003c')).join(',');
}

/** 从正式主题提取最小配色，校验函数作为参数内联，避免脚本依赖模块作用域或携带完整主题库。 */
function createThemeScript() {
  const surfaceColorNames = [
    'canvas',
    'text',
    'surface',
    'text-secondary',
    'border-subtle',
    'accent',
    'accent-hover',
    'accent-active',
    'accent-border',
    'on-accent',
    'danger',
  ];
  const colorNames = [
    ...surfaceColorNames,
    'button-bg',
    'button-text',
    'button-border',
    'button-hover-bg',
    'button-active-bg',
    'button-primary-text',
    'button-primary-bg',
    'button-primary-hover-bg',
    'button-primary-active-bg',
    'button-shadow',
    'button-primary-shadow',
  ];
  const colors = ['light', 'dark'].map((mode) => {
    const variables = themeVariablesByMode[mode];
    const config = appThemes[mode];
    const tokens = theme.getDesignToken(config);
    const button = config.components?.Button ?? {};
    return [
      ...surfaceColorNames.map((name) => variables[`--color-${name}`]),
      button.defaultBg ?? tokens.colorBgContainer,
      button.defaultColor ?? tokens.colorText,
      button.defaultBorderColor ?? tokens.colorBorder,
      button.defaultHoverBg ?? tokens.colorBgContainer,
      button.defaultActiveBg ?? tokens.colorBgContainer,
      button.primaryColor ?? tokens.colorTextLightSolid,
      button.colorPrimary ?? tokens.colorPrimary,
      button.colorPrimaryHover ?? tokens.colorPrimaryHover,
      button.colorPrimaryActive ?? tokens.colorPrimaryActive,
      button.defaultShadow ?? `0 ${tokens.controlOutlineWidth}px 0 ${tokens.controlTmpOutline}`,
      button.primaryShadow ?? `0 ${tokens.controlOutlineWidth}px 0 ${tokens.controlOutline}`,
    ];
  });
  const args = serializeArguments([
    bootstrapThemeKey,
    pendingThemeKey,
    defaultUserSettings.themeMode,
    colorNames,
    colors,
  ]);
  const radiusArgs = serializeArguments([
    bootstrapControlRadiusKey,
    defaultUserSettings.controlBorderRadius,
    borderRadiusRange,
  ]);
  return `;(${initializeTheme.toString()})(${userStorageKey.toString()},${parseThemeMode.toString()},${args},${readControlRadius.toString()},${radiusArgs});`;
}

/** 在图标与样式链接解析前选择缓存方案并安装样式监听，与主题脚本分别执行以保持异常隔离。 */
function createLoadingScript() {
  const args = serializeArguments([
    bootstrapLoadingKey,
    loadingStyleIds,
    defaultUserSettings.loadingStyle,
  ]);
  return `;(${initializeLoading.toString()})(${userStorageKey.toString()},${readLoadingStyle.toString()},${args});(${startBootstrapStyles.toString()})(${completeBootstrapStylesheet.toString()});`;
}

/** 仅改写应用入口的启动占位、字符集和样式链接。整段跳过注释及原始文本，属性值中的标签不参与匹配。 */
function transformBootstrapHtml(html, markup) {
  const placeholder = '<!-- app-bootstrap-loading -->';
  const tags =
    /<!--[^]*?-->|<(script|style|title|textarea|template)(?=[\t\n\f\r />])(?:"[^"]*"|'[^']*'|[^"'<>])*>[^]*?<\/\1[\t\n\f\r ]*>|<([a-z][\w:-]*)(?=[\t\n\f\r />])(?:"[^"]*"|'[^']*'|[^"'<>])*>/gi;
  let placeholders = 0;
  const transformed = html.replace(tags, (tag, rawContent, tagName) => {
    if (tag === placeholder) {
      placeholders++;
      return markup;
    }
    const name = tagName?.toLowerCase();
    if (name !== 'link' && name !== 'meta') return tag;

    // 按完整属性名取第一个值，避免 data-rel、data-media 或其他属性值中的文本冒充独立属性。
    const attributes = new Map();
    const source = tag.slice(name.length + 1, -1);
    for (const [, key, quoted, singleQuoted, unquoted] of source.matchAll(
      /[^\S\v]+([^\s"'<>/=]+)(?:[^\S\v]*=[^\S\v]*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g,
    )) {
      const attribute = key.toLowerCase();
      if (!attributes.has(attribute)) attributes.set(attribute, quoted ?? singleQuoted ?? unquoted);
    }
    // 字符集统一由头部标签注入，保证它早于启动脚本并位于前 1024 字节内。
    if (name === 'meta') return attributes.has('charset') ? '' : tag;

    const rel =
      attributes
        .get('rel')
        ?.toLowerCase()
        .split(/[\t\n\f\r ]+/) ?? [];
    if (
      !rel.includes('stylesheet') ||
      rel.includes('alternate') ||
      !attributes.get('href')?.trim() ||
      attributes.has('media') ||
      attributes.has('disabled') ||
      attributes.has('title')
    )
      return tag;

    // 普通样式先按 print 下载，head 脚本和 React 入口通过此标记完成屏幕样式交接。
    return `${tag.slice(0, 5)} media="print" data-bootstrap-stylesheet${tag.slice(5)}`;
  });
  if (placeholders !== 1) throw new Error(`入口 HTML 必须包含一个 ${placeholder} 启动占位`);
  return transformed;
}

/** 开发与生产共用一次 HTML 转换；静态画面、内联脚本和 UnoCSS 在插件创建时生成，后续转换复用。 */
export function bootstrapPlugin() {
  const markup = renderBootstrapLoading();
  // 复用当前 Vite 的压缩器，缩小三个独立同步脚本；不混淆 DOM 属性或引入运行时依赖。
  const scripts = Promise.all(
    [
      createThemeScript(),
      createLoadingScript(),
      `;(${startBootstrapFailure.toString()})(${formatFailureDetails.toString()},${parseStackTrace.toString()},${getDiagnosticPreview.toString()});`,
    ].map(async (source, index) => {
      const result = await minify(`bootstrap-${index}.js`, source, { module: false });
      if (result.errors.length) throw new Error('启动脚本压缩失败', { cause: result.errors });
      return result.code;
    }),
  );
  // React 会把 class 内的 & 转义为实体，提取工具类前恢复，保证祖先属性变体与真实 DOM 一致。
  // 不生成 preflight，避免为临时画面重复注入会影响整个页面的基础样式。
  const css = createGenerator(unoConfig).then((uno) =>
    // 详情行按用户展开后创建；把内联控制器中的完整类名一并提取，避免依赖主样式下载。
    uno.generate(markup.replaceAll('&amp;', '&') + startBootstrapFailure.toString(), {
      preflights: false,
      minify: true,
    }),
  );
  return {
    name: 'html-bootstrap',
    transformIndexHtml: {
      // 生产主样式链接由 Vite 注入；在常规转换之后处理，才能把这些链接纳入启动等待。
      order: 'post',
      async handler(html) {
        const [themeScript, loadingScript, failureScript] = await scripts;
        return {
          html: transformBootstrapHtml(html, markup),
          // 固定顺序：字符集 → 启动异常监听 → 最小配色 → 图标和样式监听 → 内联样式。
          // 各同步脚本独立执行，使主题异常不阻断图标初始化，并保留原有 ID 供定位与验证。
          tags: [
            { tag: 'meta', attrs: { charset: 'UTF-8' }, injectTo: 'head-prepend' },
            {
              tag: 'script',
              attrs: { id: 'failure-bootstrap' },
              children: failureScript,
              injectTo: 'head-prepend',
            },
            {
              tag: 'script',
              attrs: { id: 'theme-bootstrap' },
              children: themeScript,
              injectTo: 'head-prepend',
            },
            {
              tag: 'script',
              attrs: { id: 'loading-bootstrap' },
              children: loadingScript,
              injectTo: 'head-prepend',
            },
            {
              tag: 'style',
              attrs: { id: 'loading-bootstrap-style' },
              children: (await css).css,
              injectTo: 'head-prepend',
            },
          ],
        };
      },
    },
  };
}
