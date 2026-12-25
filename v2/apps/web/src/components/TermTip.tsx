import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

export interface TermExplanation {
  readonly title: string;
  readonly summary: string;
}

export const TERM_GLOSSARY_KO: Readonly<Record<string, TermExplanation>> = {
  ftd: {
    title: '확인 상승일 (FTD)',
    summary:
      '하락 저점 이후 4거래일 이상 지난 날, 전일보다 많은 거래량으로 지수가 +1.25% 이상 오르면 기관 매수 복귀 신호로 점검합니다.',
  },
  distribution: {
    title: '분배일 (Distribution Day)',
    summary:
      '전일보다 거래량이 늘면서 지수가 0.2% 이상 하락한 날입니다. 25거래일 중 6회 이상 쌓이면 매도 압력 경계 구간으로 봅니다.',
  },
  reverseDcf: {
    title: '시장 기대치 (Reverse DCF)',
    summary:
      '현재 주가가 정당화되려면 앞으로 10년간 현금흐름이 매년 몇 %씩 성장해야 하는지 역산한 시장의 눈높이입니다.',
  },
  rvol: {
    title: '상대거래량 (RVOL)',
    summary:
      '최근 20거래일 평균 대비 당일 거래량 배수입니다. 1.5x 이상이면 평소보다 자금 유입·이탈이 활발한 날을 뜻합니다.',
  },
  vs50: {
    title: '50일선 이격',
    summary:
      '현재 주가가 중기 추세선(50거래일 평균)보다 얼마나 위(+) 또는 아래(-)에 있는지 보여줍니다.',
  },
  vs200: {
    title: '200일선 이격',
    summary:
      '현재 주가가 장기 추세선(200거래일 평균) 대비 어느 위치인지 나타냅니다. 장기 추세 유지 여부를 가늠합니다.',
  },
  rsi: {
    title: 'RSI (14일 상대강도)',
    summary:
      '최근 14거래일의 상승·하락 힘의 균형(0~100)입니다. 70 이상은 단기 과열, 30 이하는 과매도 경계권으로 참고합니다.',
  },
  breadth: {
    title: '시장 폭 (Breadth)',
    summary:
      '지수 구성 종목 중 50일선·200일선 위에 있는 종목 비중입니다. 60% 이상이면 건강한 확산, 40% 미만이면 취약 구간으로 봅니다.',
  },
  hyOas: {
    title: '하이일드 신용 스프레드 (HY OAS)',
    summary:
      '신용등급이 낮은 회사채와 미국 국채의 금리 차(bp)입니다. 빠르게 벌어질수록 기업의 자금 조달 부담과 시장 경색 신호로 봅니다.',
  },
  percentile: {
    title: '팩터 백분위 (0~100)',
    summary:
      '모멘텀·추세·저변동·가치·퀄리티를 종합해 같은 시장 종목 중 상대 위치를 매긴 점수입니다. 매수 추천이 아닌 비교 지표입니다.',
  },
  vcp: {
    title: '변동성 수축 (VCP)',
    summary:
      '주가 등락폭과 거래량이 점차 좁아지며 매물을 소화하는 차트 구조입니다. 돌파 시 거래량 동반 여부를 함께 확인합니다.',
  },
  fpe: {
    title: '선행 P/E (Forward P/E)',
    summary:
      '향후 12개월 예상 순이익 대비 현재 주가의 배수입니다. 이익 성장률·업종 평균과 나란히 비교해야 정확합니다.',
  },
  dxy: {
    title: '달러 인덱스 (DXY)',
    summary:
      '유로·엔 등 주요 6개 통화 대비 미국 달러의 상대 강도입니다. 달러가 급등하면 글로벌 유동성과 원화에 부담을 줍니다.',
  },
  us10y: {
    title: '미국채 10년물 금리',
    summary:
      '주식 밸류에이션(할인율)의 기준이 되는 장기 국채 금리입니다. 20거래일 동안 빠르게 오르면 성장주에 부담이 커집니다.',
  },
};

export type TermKey = keyof typeof TERM_GLOSSARY_KO;

interface TermTipProps {
  readonly term: TermKey;
  readonly label?: string;
  readonly align?: 'left' | 'right' | 'center';
  readonly className?: string;
}

/**
 * Plain-Korean inline explanation popover for non-obvious investment terms.
 * Works seamlessly via hover on desktop and tap/click on mobile.
 */
export function TermTip({ term, label, align = 'left', className = '' }: TermTipProps) {
  const info = TERM_GLOSSARY_KO[term];
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hovered || pinned;
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const tipId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPinned(false);
        setHovered(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinned(false);
        setHovered(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!info) return label ? <span className={className}>{label}</span> : null;

  const posClass =
    align === 'right'
      ? 'right-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'left-0';

  return (
    <span
      ref={wrapRef}
      className={`relative inline-flex items-center gap-0.5 align-middle ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onBlur={(e) => {
        if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) {
          setPinned(false);
          setHovered(false);
        }
      }}
    >
      {label ? <span>{label}</span> : null}
      <button
        type="button"
        aria-label={`${info.title} 설명 보기`}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          if (pinned) {
            setPinned(false);
            setHovered(false);
          } else {
            setPinned(true);
          }
        }}
        className="-m-1 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-1 text-[var(--text-muted)] hover:text-[var(--accent)]"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open ? (
        <span
          id={tipId}
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full z-50 mt-1.5 block w-[264px] max-w-[82vw] rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2.5 text-left text-[11.5px] font-normal leading-relaxed text-[var(--text-secondary)] shadow-[var(--shadow-popover)] ${posClass}`}
        >
          <span className="mb-0.5 block text-[12px] font-bold text-[var(--text-primary)]">{info.title}</span>
          <span>{info.summary}</span>
        </span>
      ) : null}
    </span>
  );
}
