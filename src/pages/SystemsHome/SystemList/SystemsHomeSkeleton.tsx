/** 系统目录骨架沿用卡片布局与区块尺寸，减少加载交接时的布局跳动。 */
import { Skeleton } from 'antd';
import {
  systemCardContainer,
  systemCardDescriptionHeight,
  systemCardFooter,
  systemCardFrame,
  systemCardGrid,
  systemCardPadding,
  systemEntryGrid,
} from './layout';

// Ant Design 给 Skeleton.Input 内层设了默认最小宽度，需跟随外层宽度避免撑破卡片行。
const skeletonInputWidth = '[&_.ant-skeleton-input]:min-w-0! [&_.ant-skeleton-input]:w-full!';

// 多张卡片在标题、副标题和末行描述上保留轻微长度错落，贴近真实目录观感。
const cardPlaceholders = [
  { title: 'w-92px!', code: 'w-56px!', subtitle: 'w-3/5!', descriptionTail: '68%' },
  { title: 'w-108px!', code: 'w-64px!', subtitle: 'w-2/3!', descriptionTail: '54%' },
  { title: 'w-76px!', code: 'w-52px!', subtitle: 'w-1/2!', descriptionTail: '76%' },
] as const;

const entryLabelWidths = ['w-56px!', 'w-70px!'] as const;

export default function SystemsHomeSkeleton({ count }: { count: number }) {
  return (
    <div aria-busy className={systemCardContainer}>
      <span className="sr-only" role="status">
        系统列表加载中…
      </span>
      <div className={systemCardGrid} aria-hidden="true">
        {Array.from({ length: count }, (_, index) => {
          const placeholder = cardPlaceholders[index % cardPlaceholders.length];
          return (
            <div key={index} className={systemCardFrame}>
              <div className={`flex min-w-0 flex-1 flex-col gap-2.5 ${systemCardPadding}`}>
                <div className="flex w-full min-w-0 flex-1 flex-col gap-2.5">
                  <div className="flex h-42px min-w-0 items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex h-24px min-w-0 items-center gap-1.5 overflow-hidden">
                        <Skeleton.Input
                          active
                          className={`${placeholder.title} flex! min-w-44px shrink items-center [&_.ant-skeleton-input]:h-18px! ${skeletonInputWidth}`}
                        />
                        <Skeleton.Input
                          active
                          className={`${placeholder.code} flex! shrink-0 items-center [&_.ant-skeleton-input]:h-20px! [&_.ant-skeleton-input]:rounded-full! ${skeletonInputWidth}`}
                        />
                        <Skeleton.Input
                          active
                          className={`w-34px! flex! shrink-0 items-center [&_.ant-skeleton-input]:h-20px! [&_.ant-skeleton-input]:rounded-full! ${skeletonInputWidth}`}
                        />
                      </div>
                      <div className="mt-0.5 flex h-16px items-center">
                        <Skeleton.Input
                          active
                          className={`${placeholder.subtitle} flex! max-w-220px items-center [&_.ant-skeleton-input]:h-12px! ${skeletonInputWidth}`}
                        />
                      </div>
                    </div>
                    <Skeleton.Avatar
                      active
                      size={24}
                      shape="square"
                      className="flex! shrink-0 [&_.ant-skeleton-avatar]:rounded-control!"
                    />
                  </div>
                  <Skeleton
                    active
                    title={false}
                    paragraph={{ rows: 2, width: ['100%', placeholder.descriptionTail] }}
                    className={`${systemCardDescriptionHeight} [&_.ant-skeleton-paragraph]:m-0! [&_.ant-skeleton-paragraph]:py-3px! [&_.ant-skeleton-paragraph>li]:h-12px! [&_.ant-skeleton-paragraph>li+li]:mt-1.5!`}
                  />
                </div>
                <div className="mt-auto">
                  <div className={systemEntryGrid}>
                    {entryLabelWidths.map((labelWidth, entry) => (
                      <div
                        key={entry}
                        className="flex h-92px min-w-0 flex-col items-center justify-center gap-2"
                      >
                        <div className="relative inline-flex">
                          <Skeleton.Avatar
                            active
                            shape="square"
                            size={36}
                            className="flex! [&_.ant-skeleton-avatar]:rounded-ui!"
                          />
                          <Skeleton.Avatar
                            active
                            size={16}
                            className="absolute -top-1 left-[calc(100%-6px)] flex! [&_.ant-skeleton-avatar]:ring-2 [&_.ant-skeleton-avatar]:ring-surface"
                          />
                        </div>
                        <div className="flex h-18px items-center">
                          <Skeleton.Input
                            active
                            className={`${labelWidth} flex! items-center [&_.ant-skeleton-input]:h-14px! ${skeletonInputWidth}`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div
                className={`flex min-w-0 items-center justify-between gap-2 ${systemCardPadding} ${systemCardFooter}`}
              >
                <div className="flex items-center -space-x-2">
                  {[0, 1, 2].map((owner) => (
                    <Skeleton.Avatar
                      key={owner}
                      active
                      size={24}
                      className="flex! [&_.ant-skeleton-avatar]:ring-2 [&_.ant-skeleton-avatar]:ring-[color-mix(in_srgb,var(--color-canvas)_45%,var(--color-surface))]"
                    />
                  ))}
                </div>
                <Skeleton.Input
                  active
                  className={`w-68px! flex! shrink-0 items-center [&_.ant-skeleton-input]:h-22px! [&_.ant-skeleton-input]:rounded-full! ${skeletonInputWidth}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
