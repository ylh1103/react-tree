/** 推导当前编码来源并查询目录，供新增与编辑表单共用。 */
import { useQuery } from '@tanstack/react-query';
import { useDebounce } from 'ahooks';
import { ftcSubsystemOptions, subsystemMetadataOptions } from '@/queries/systems';
import type { SubsystemMetadata, SystemInfo } from '@/types/systems';

const ftcNamePattern = /^[a-z0-9_-]{1,3}$/i;
const archCodePattern = /^[a-z0-9_.]{1,100}$/i;
const lookupDelay = 300;

type LookupStatus =
  | { status: 'idle' | 'loading' | 'product-missing' | 'subsystem-missing' }
  | { status: 'matched'; record: SystemInfo | SubsystemMetadata; source: 'saved' | 'directory' }
  | { status: 'error'; error: Error; retry: () => void };

export function useSystemDirectoryLookup({
  system,
  autoMatchCode,
  systemName,
  typedCode,
}: {
  system?: SystemInfo;
  autoMatchCode: boolean;
  systemName: string;
  typedCode: string;
}): LookupStatus & { code: string } {
  const product = autoMatchCode ? systemName.trim().toUpperCase() : '';
  const validProduct = ftcNamePattern.test(product) ? product : '';
  const debouncedProduct = useDebounce(validProduct, { wait: lookupDelay });
  // 防抖窗口内立即停用旧查询键，避免旧编码或迟到响应回填当前表单。
  const productKey = validProduct === debouncedProduct ? validProduct : '';
  const ftc = useQuery({ ...ftcSubsystemOptions(productKey), enabled: !!productKey });

  const matchedProduct = productKey && ftc.isSuccess ? ftc.data : undefined;
  const code = autoMatchCode ? (matchedProduct?.systemArchNo ?? '') : typedCode;
  // 编辑时优先复用列表快照。改回原编码也回到该快照，目录缓存独立于它。
  const savedRecord = system && code === system.systemArchNo && code ? system : undefined;
  const validCode = !savedRecord && archCodePattern.test(code) ? code : '';
  const manualCode = autoMatchCode ? '' : validCode;
  const debouncedCode = useDebounce(manualCode, { wait: lookupDelay });
  // 只防抖用户输入。FTC 匹配接口返回编码后可立即读取对应目录。
  const codeKey = autoMatchCode ? validCode : manualCode === debouncedCode ? manualCode : '';
  const metadata = useQuery({ ...subsystemMetadataOptions(codeKey), enabled: !!codeKey });

  if (savedRecord && archCodePattern.test(code)) {
    return { code, status: 'matched', source: 'saved', record: savedRecord };
  }
  if (validProduct && (!productKey || ftc.isPending)) return { code, status: 'loading' };
  if (productKey && ftc.error) {
    return { code, status: 'error', error: ftc.error, retry: () => void ftc.refetch() };
  }
  if (productKey && ftc.isSuccess && !ftc.data) return { code, status: 'product-missing' };

  if (validCode && (!codeKey || metadata.isPending)) return { code, status: 'loading' };
  // 重查失败时即使 Query 仍保留缓存，也要阻止提交，直到该编码重新校验成功。
  if (codeKey && metadata.error) {
    return { code, status: 'error', error: metadata.error, retry: () => void metadata.refetch() };
  }
  if (codeKey && metadata.isSuccess) {
    return metadata.data
      ? { code, status: 'matched', source: 'directory', record: metadata.data }
      : { code, status: 'subsystem-missing' };
  }
  return { code, status: 'idle' };
}
