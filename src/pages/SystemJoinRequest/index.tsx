/** 展示分享链接中的申请信息；审批入口预留，接入服务前不改变成员权限。 */
import { Alert, App, Avatar, Button, theme } from 'antd';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppSelector } from '@/store/hooks';
import { readSystemJoinLink } from '@/utils/systemJoinLink';
import {
  getSystemRolePalette,
  systemJoinRoleLabels,
  systemRoleDescriptions,
  systemRoleTags,
} from '@/utils/systemRoles';

export default function SystemJoinRequestPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const currentYstId = useAppSelector((state) => state.user.userInfo?.ystId);
  const request = readSystemJoinLink(params);
  const rolePalette = request ? getSystemRolePalette(token)[request.role] : undefined;
  const roleIcon = request ? systemRoleTags[request.role].icon : undefined;
  const isSelfRequest = Boolean(request && currentYstId && currentYstId === request.ystId);
  const applicantInitial = request?.userName ? Array.from(request.userName)[0] : undefined;

  return (
    <div className="box-border grid min-h-full w-full place-items-center px-4 py-6 [@media(min-width:600px)]:py-10 [@media(min-width:600px)]:pb-16">
      <section
        className="workspace-panel w-full max-w-632px min-w-0 p-5 shadow-[0_16px_40px_var(--color-tree-filter-shadow)] [@media(min-width:600px)]:p-9"
        aria-labelledby="join-request-title"
      >
        <header className="mb-6 flex items-center gap-4 [@media(min-width:600px)]:mb-7">
          <div className="grid size-52px shrink-0 place-items-center rounded-ui bg-hover text-accent-text">
            <span className="i-lucide-user-round-plus size-24px" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1
              id="join-request-title"
              className="m-0 text-24px font-700 leading-tight [@media(min-width:600px)]:text-26px"
            >
              系统加入申请
            </h1>
            <p className="m-0 mt-1 text-13px leading-18px text-text-secondary">
              请核对申请人与目标角色，确认无误后通过申请
            </p>
          </div>
        </header>

        {request ? (
          <>
            <div className="flex items-center gap-4 rounded-ui bg-accent p-5 text-on-accent [--join-ring:color-mix(in_srgb,currentColor_16%,transparent)] [background-image:radial-gradient(circle_at_right_40px_top_40px,transparent_49px,var(--join-ring)_49px_50.5px,transparent_50.5px_79px,var(--join-ring)_79px_80.5px,transparent_80.5px_107px,var(--join-ring)_107px_108.5px,transparent_108.5px),linear-gradient(135deg,var(--color-accent),color-mix(in_srgb,var(--color-accent)_82%,#0052cc))] [html[data-theme=dark]_&]:bg-hover [html[data-theme=dark]_&]:text-text [html[data-theme=dark]_&]:[--join-ring:color-mix(in_srgb,var(--color-accent)_16%,transparent)] [html[data-theme=dark]_&]:[background-image:radial-gradient(circle_at_right_40px_top_40px,transparent_49px,var(--join-ring)_49px_50.5px,transparent_50.5px_79px,var(--join-ring)_79px_80.5px,transparent_80.5px_107px,var(--join-ring)_107px_108.5px,transparent_108.5px)] [@media(min-width:600px)]:gap-4.5 [@media(min-width:600px)]:p-7">
              <div className="grid size-52px shrink-0 place-items-center rounded-ui bg-[var(--join-ring)] [html[data-theme=dark]_&]:text-accent-text [@media(min-width:600px)]:size-60px">
                <span className="i-lucide-layers size-26px" aria-hidden="true" />
              </div>
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="m-0 text-26px font-700 leading-tight [@media(min-width:600px)]:text-32px">
                  {request.systemName}
                </p>
                {request.systemChineseName && (
                  <p className="m-0 mt-1 text-15px font-500 leading-6 opacity-90 [html[data-theme=dark]_&]:text-text-secondary">
                    {request.systemChineseName}
                  </p>
                )}
              </div>
            </div>

            <dl className="m-0 mt-3 grid gap-3 [@media(min-width:440px)]:grid-cols-2">
              <div className="min-w-0 rounded-ui bg-watermark p-4 [@media(min-width:600px)]:p-5">
                <dt className="text-12px font-500 leading-18px text-text-muted">申请人</dt>
                <dd className="m-0 mt-2.5 flex min-w-0 items-center gap-3">
                  <Avatar
                    size={36}
                    className="shrink-0 bg-hover! text-14px! font-600! text-accent-text!"
                    icon={
                      !applicantInitial && (
                        <span className="i-lucide-user-round size-16px" aria-hidden="true" />
                      )
                    }
                    aria-hidden="true"
                  >
                    {applicantInitial}
                  </Avatar>
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {request.userName ? (
                      <>
                        <div className="text-18px font-700 leading-24px text-text">
                          {request.userName}
                        </div>
                        <div className="mt-0.5 text-12px leading-18px text-text-muted tabular-nums">
                          {request.ystId}
                        </div>
                      </>
                    ) : (
                      <div className="text-18px font-700 leading-24px text-text tabular-nums">
                        {request.ystId}
                      </div>
                    )}
                  </div>
                </dd>
              </div>
              <div
                className="min-w-0 rounded-ui p-4 [@media(min-width:600px)]:p-5"
                style={rolePalette}
              >
                <dt className="text-12px font-500 leading-18px opacity-75">申请角色</dt>
                <dd className="m-0 mt-2.5">
                  <div className="flex items-center gap-2 text-18px font-700 leading-24px">
                    {roleIcon && (
                      <span className={`${roleIcon} size-18px shrink-0`} aria-hidden="true" />
                    )}
                    <span>{systemJoinRoleLabels[request.role]}</span>
                  </div>
                  <p className="m-0 mt-0.5 text-12px leading-18px opacity-80">
                    {systemRoleDescriptions[request.role]}
                  </p>
                </dd>
              </div>
            </dl>

            {isSelfRequest && (
              <p className="m-0 mt-4 flex items-center gap-1.5 text-12px leading-18px text-text-muted">
                <span
                  className="i-lucide-info size-14px shrink-0 text-accent-text"
                  aria-hidden="true"
                />
                <span>这是你发起的申请链接，请转发给系统负责人审批。</span>
              </p>
            )}
          </>
        ) : (
          <Alert showIcon type="warning" title="申请链接不完整或无效，请向申请人索取完整链接。" />
        )}

        <footer className="mt-6 flex justify-end [@media(min-width:600px)]:mt-7">
          <div className="grid w-full grid-cols-2 gap-3 [@media(min-width:440px)]:w-auto [@media(min-width:440px)]:grid-cols-[112px_124px]">
            <Button
              size="large"
              variant="filled"
              color="default"
              icon={<span className="i-lucide-house size-15px" aria-hidden="true" />}
              onClick={() => navigate('/')}
            >
              返回首页
            </Button>
            <Button
              type="primary"
              size="large"
              icon={<span className="i-lucide-check size-15px" aria-hidden="true" />}
              disabled={!request}
              onClick={() => void message.info('审批功能尚未接入，暂时无法通过申请。')}
            >
              通过申请
            </Button>
          </div>
        </footer>
      </section>
    </div>
  );
}
