import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import dayjs from 'dayjs';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date, format = 'YYYY-MM-DD') {
  return dayjs(date).format(format);
}

export function formatDateTime(date: string | Date) {
  return dayjs(date).format('YYYY-MM-DD HH:mm:ss');
}

export function formatCurrency(amount: number) {
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
  }).format(amount);
}

export function formatNumber(num: number) {
  return new Intl.NumberFormat('zh-CN').format(num);
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

/**
 * 金额转人民币大写（费用报销单合计金额大写用）
 * 例：18810 → 壹万捌仟捌佰壹拾元整；1528.5 → 壹仟伍佰贰拾捌元伍角；1010 → 壹仟零壹拾元整
 */
export function numberToChineseAmount(amount: number): string {
  if (amount == null || isNaN(amount)) return '';
  const digits = '零壹贰叁肆伍陆柒捌玖';
  const units = ['', '拾', '佰', '仟'];
  const bigUnits = ['', '万', '亿'];
  const negative = amount < 0;
  const n = Math.abs(Math.round(amount * 100) / 100);
  const yuan = Math.floor(n);
  const cents = Math.round((n - yuan) * 100);
  const jiao = Math.floor(cents / 10);
  const fen = cents % 10;

  if (yuan === 0 && jiao === 0 && fen === 0) return '零元整';

  // 整数部分每 4 位一组
  const groups: number[] = [];
  let rest = yuan;
  while (rest > 0) {
    groups.push(rest % 10000);
    rest = Math.floor(rest / 10000);
  }
  let result = '';
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) continue;
    let gStr = '';
    let zeroPending = false;
    for (let d = 3; d >= 0; d--) {
      const digit = Math.floor(g / Math.pow(10, d)) % 10;
      if (digit === 0) {
        zeroPending = gStr !== '';
      } else {
        if (zeroPending) gStr += '零';
        gStr += digits[digit] + units[d];
        zeroPending = false;
      }
    }
    result += gStr + bigUnits[i];
  }
  result += '元';

  // 角分部分
  if (jiao === 0 && fen === 0) {
    result += '整';
  } else {
    if (jiao > 0) {
      result += digits[jiao] + '角';
    } else if (fen > 0) {
      result += '零';
    }
    if (fen > 0) {
      result += digits[fen] + '分';
    }
  }
  return (negative ? '负' : '') + result;
}
