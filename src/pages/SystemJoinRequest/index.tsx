/**
 * 系统加入申请审批页：展示分享链接中的申请详情与核验反馈；
 * 权限核验、前置检查与成员写入由 useJoinApproval 编排。
 */
import { Avatar, Button, Spin, Tooltip, theme } from 'antd';
import { useNavigate, useSearchParams } from 'react-router';
import { platformHome } from '@/router/workspace/paths';
import {
  getSystemRolePalette,
  systemJoinRoleLabels,
  systemRoleDescriptions,
  systemRoleTags,
} from '@/utils/systemRoles';
import type { ApprovalNotice } from './approvalAccess';
import { useJoinApproval } from './useJoinApproval';

const pageShellClass =
  'box-border grid min-h-full w-full place-items-center bg-[radial-gradient(ellipse_70%_42%_at_50%_0%,color-mix(in_srgb,var(--color-accent)_6%,transparent),transparent_72%)] px-4 py-6 [@media(min-width:600px)]:py-10 [@media(min-width:600px)]:pb-16';
const cardShellClass =
  'w-full min-w-0 rounded-ui bg-surface text-text shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-8px_rgba(15,23,42,0.08),0_24px_48px_-16px_rgba(15,23,42,0.06)] [--color-text:var(--color-surface-text)] [html[data-theme=dark]_&]:shadow-[0_20px_48px_-12px_rgba(0,0,0,0.48)]';

function ApprovalNoticeBanner({
  notice,
  onRetry,
}: {
  notice: ApprovalNotice;
  onRetry: () => void;
}) {
  const { token } = theme.useToken();

  if (notice.tone === 'checking') {
    return (
      <p className="m-0 flex items-center gap-2.5 rounded-control bg-watermark px-3.5 py-2.5 text-13px font-500 leading-20px text-text-secondary">
        <Spin size="small" />
        <span>{notice.text}</span>
      </p>
    );
  }

  if (notice.tone === 'error') {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-control px-3.5 py-2.5 text-13px font-500 leading-20px"
        style={{ background: token.colorErrorBg, color: token.colorErrorText }}
      >
        <span className="flex min-w-0 items-start gap-2">
          <span className="i-lucide-circle-alert mt-2px size-16px shrink-0" aria-hidden="true" />
          <span>{notice.text}</span>
        </span>
        {notice.canRetry && (
          <Button
            type="link"
            size="small"
            className="h-auto! p-0! text-13px! font-500!"
            onClick={onRetry}
          >
            重试
          </Button>
        )}
      </div>
    );
  }

  const toneStyles = {
    warning: { background: token.colorWarningBg, color: token.colorWarningText },
    info: { background: token.colorInfoBg, color: token.colorInfoText },
    success: { background: token.colorSuccessBg, color: token.colorSuccessText },
  }[notice.tone];

  return (
    <p
      className="m-0 flex items-start gap-2 rounded-control px-3.5 py-2.5 text-13px font-500 leading-20px"
      style={toneStyles}
    >
      <span className={`${notice.icon} mt-2px size-16px shrink-0`} aria-hidden="true" />
      <span>{notice.text}</span>
    </p>
  );
}

export default function SystemJoinRequestPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const {
    request,
    displayYstId,
    displayApplicantName,
    displaySystemChineseName,
    isSystemChineseNameLoading,
    isApproved,
    isVerifying,
    isSubmitting,
    isRoleChange,
    canApprove,
    approveDisabledReason,
    notice,
    handleApprove,
    handleRetry,
  } = useJoinApproval(params);

  const rolePalette = request ? getSystemRolePalette(token)[request.role] : undefined;
  const roleIcon = request ? systemRoleTags[request.role].icon : undefined;
  const applicantInitial = displayApplicantName ? Array.from(displayApplicantName)[0] : undefined;

  if (!request) {
    return (
      <div className={pageShellClass}>
        <section
          className={`${cardShellClass} flex max-w-460px flex-col items-center px-6 py-10 text-center [@media(min-width:600px)]:px-10 [@media(min-width:600px)]:py-12`}
          aria-labelledby="join-request-title"
        >
          <div
            className="grid size-64px place-items-center rounded-ui"
            style={{ background: token.colorWarningBg, color: token.colorWarningText }}
            aria-hidden="true"
          >
            <span className="i-lucide-link-2-off size-28px" />
          </div>
          <h1
            id="join-request-title"
            className="m-0 mt-5 text-20px font-700 leading-28px tracking-[-0.015em] text-text [text-wrap:balance]"
          >
            申请链接无效
          </h1>
          <p className="m-0 mt-2 max-w-300px text-13px leading-20px text-text-secondary [text-wrap:pretty]">
            链接缺少必要的申请信息或格式不正确，请联系申请人重新复制完整链接。
          </p>
          <Button
            type="primary"
            size="large"
            className="mt-7 min-w-132px! transition-transform duration-100 motion-reduce:transition-none active:scale-[0.96]"
            icon={<span className="i-lucide-house size-15px" aria-hidden="true" />}
            onClick={() => navigate('/')}
          >
            返回首页
          </Button>
        </section>
      </div>
    );
  }

  return (
    <div className={pageShellClass}>
      <section
        className={`${cardShellClass} max-w-580px p-6 [@media(min-width:600px)]:p-8`}
        aria-labelledby="join-request-title"
      >
        <header className="mb-6 flex items-center gap-4">
          <div
            className="grid size-48px shrink-0 place-items-center rounded-control bg-hover text-accent-text"
            aria-hidden="true"
          >
            <span className="i-lucide-user-round-plus size-22px" />
          </div>
          <div className="min-w-0">
            <h1
              id="join-request-title"
              className="m-0 text-22px font-700 leading-28px tracking-[-0.015em] text-text [text-wrap:balance] [@media(min-width:600px)]:text-24px [@media(min-width:600px)]:leading-30px"
            >
              系统加入申请
            </h1>
            <p className="m-0 mt-1 text-13px leading-18px text-text-secondary">
              请核对申请人与目标角色，确认无误后通过申请
            </p>
          </div>
        </header>

        <div className="relative isolate overflow-hidden rounded-ui bg-[radial-gradient(circle_at_90%_15%,color-mix(in_srgb,var(--color-accent)_14%,transparent),transparent_55%),linear-gradient(125deg,color-mix(in_srgb,var(--color-hover)_92%,var(--color-surface))_0%,color-mix(in_srgb,var(--color-hover)_46%,var(--color-surface))_62%,color-mix(in_srgb,var(--color-accent-bg-hover)_30%,var(--color-surface))_100%)] px-5 py-5 text-text [@media(min-width:600px)]:px-6 [@media(min-width:600px)]:py-6">
          <span
            className="i-lucide-layers pointer-events-none absolute -bottom-7 right-3 -z-1 size-116px select-none text-accent opacity-[0.07] [html[data-theme=dark]_&]:opacity-[0.11]"
            aria-hidden="true"
          />
          <div className="flex items-center gap-4">
            <div
              className="grid size-52px shrink-0 place-items-center rounded-control bg-surface text-accent-text shadow-[0_6px_16px_-6px_color-mix(in_srgb,var(--color-accent)_30%,transparent),0_1px_2px_var(--color-tree-preview-shadow)] [html[data-theme=dark]_&]:shadow-[0_4px_14px_-4px_rgba(0,0,0,0.45)] [@media(min-width:600px)]:size-56px"
              aria-hidden="true"
            >
              <span className="i-lucide-layers size-24px" />
            </div>
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <p className="m-0 text-24px font-700 leading-30px tracking-[-0.02em] text-text [@media(min-width:600px)]:text-26px [@media(min-width:600px)]:leading-32px">
                {request.systemName}
              </p>
              {displaySystemChineseName ? (
                <p className="m-0 mt-1 text-13px font-400 leading-20px text-text-secondary [@media(min-width:600px)]:text-14px">
                  {displaySystemChineseName}
                </p>
              ) : (
                isSystemChineseNameLoading && (
                  <span
                    className="mt-1.5 block h-14px w-120px rounded-full bg-text/8 animate-pulse motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                )
              )}
            </div>
          </div>
        </div>

        <dl className="m-0 mt-3.5 grid gap-3.5 [@media(min-width:480px)]:grid-cols-2">
          <div className="min-w-0 rounded-ui bg-watermark p-4.5 [@media(min-width:600px)]:p-5">
            <dt className="text-12px font-500 leading-18px text-text-muted">申请人</dt>
            <dd className="m-0 mt-3 flex min-w-0 items-center gap-3">
              <Avatar
                size={40}
                className="shrink-0 bg-hover! text-15px! font-600! text-accent-text!"
                icon={
                  !applicantInitial && (
                    <span className="i-lucide-user-round size-18px" aria-hidden="true" />
                  )
                }
                aria-hidden="true"
              >
                {applicantInitial}
              </Avatar>
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {displayApplicantName ? (
                  <>
                    <div className="text-16px font-600 leading-22px text-text">
                      {displayApplicantName}
                    </div>
                    <div className="mt-0.5 font-mono text-12px leading-16px text-text-muted tabular-nums">
                      {displayYstId}
                    </div>
                  </>
                ) : (
                  <div className="font-mono text-16px font-600 leading-22px text-text tabular-nums">
                    {displayYstId}
                  </div>
                )}
              </div>
            </dd>
          </div>

          <div
            className="min-w-0 rounded-ui p-4.5 [@media(min-width:600px)]:p-5"
            style={rolePalette}
          >
            <dt className="text-12px font-500 leading-18px opacity-75">申请角色</dt>
            <dd className="m-0 mt-3 flex min-w-0 items-center gap-3">
              <span
                className="grid size-40px shrink-0 place-items-center rounded-control bg-surface shadow-[0_2px_6px_-1px_var(--color-tree-preview-shadow)]"
                aria-hidden="true"
              >
                {roleIcon && <span className={`${roleIcon} size-18px`} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-16px font-700 leading-22px">
                  {systemJoinRoleLabels[request.role]}
                </div>
                <p className="m-0 mt-0.5 text-12px leading-16px opacity-80 [text-wrap:pretty]">
                  {systemRoleDescriptions[request.role]}
                </p>
              </div>
            </dd>
          </div>
        </dl>

        <div className={notice ? 'mt-4' : undefined} role="status" aria-live="polite">
          {notice && <ApprovalNoticeBanner notice={notice} onRetry={handleRetry} />}
        </div>

        <footer className="mt-6 flex justify-end gap-3">
          <Button
            size="large"
            variant="filled"
            color="default"
            className="min-w-108px!"
            icon={<span className="i-lucide-house size-15px" aria-hidden="true" />}
            onClick={() => navigate('/')}
          >
            返回首页
          </Button>
          {isApproved ? (
            <Button
              type="primary"
              size="large"
              className="min-w-124px! transition-transform duration-100 motion-reduce:transition-none active:scale-[0.96]"
              icon={<span className="i-lucide-arrow-right size-15px" aria-hidden="true" />}
              onClick={() => navigate(platformHome(request.systemName, 'application'))}
            >
              进入系统
            </Button>
          ) : (
            <Tooltip title={approveDisabledReason}>
              <span className="inline-flex">
                <Button
                  type="primary"
                  size="large"
                  className="min-w-124px! transition-transform duration-100 motion-reduce:transition-none active:enabled:scale-[0.96]"
                  loading={isVerifying || isSubmitting}
                  disabled={!canApprove || isSubmitting}
                  icon={
                    !isVerifying &&
                    !isSubmitting && (
                      <span className="i-lucide-check size-15px" aria-hidden="true" />
                    )
                  }
                  onClick={handleApprove}
                >
                  {isSubmitting
                    ? '审批中'
                    : isVerifying
                      ? '校验中'
                      : isRoleChange
                        ? '确认变更'
                        : '通过申请'}
                </Button>
              </span>
            </Tooltip>
          )}
        </footer>
      </section>
    </div>
  );
}
